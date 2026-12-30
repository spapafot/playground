import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import {
  type CloudFrontClient,
  CreateDistributionWithTagsCommand,
  DeleteDistributionCommand,
  GetDistributionCommand,
} from '@aws-sdk/client-cloudfront';
import type { S3Client } from '@aws-sdk/client-s3';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import type { TagMap, TagsChange } from '../../shared/save-tags.js';
import { type BehaviorSettings, newDefaultBehavior } from '../behaviors/behavior-settings.js';
import { isNotDisabledYet } from '../cloudfront-errors.js';
import { mergeChanges } from '../merge-changes.js';
import type { OriginAccessService } from '../origin-access/origin-access-service.js';
import {
  bucketNameFromDomain,
  grantBucketRead,
  readBucketPolicy,
} from '../origins/bucket-access-service.js';
import { newOrigin, type OriginSettings } from '../origins/origin-settings.js';
import { deleteWithETag } from '../save-with-etag.js';
import type { ProtectionsService, WebAclChoice } from '../security/protections-service.js';
import {
  type DistributionDetailDto,
  type DistributionDto,
  toDistribution,
  toDistributionDetail,
} from './distribution-mappers.js';
import { applySettings, type DistributionSettings, toSettings } from './distribution-settings.js';
import {
  listDistributionSummaries,
  listTaggedDistributions,
  readConfig,
  saveDistribution,
} from './distribution-store.js';
import { changeTags, NAME_TAG, readTags, toTagItems } from './distribution-tags.js';

export type SettingsEdit = DistributionSettings & { loaded?: DistributionSettings };

export interface CreateDistributionInput {
  name: string | null;
  description: string;
  tags: TagMap;
  origin: OriginSettings;
  behavior: BehaviorSettings;
  /**
   * Makes an origin access control for the origin, and lets the distribution read the bucket when
   * the origin is one.
   */
  grantsOriginAccess: boolean;
  webAcl: WebAclChoice;
}

/** Names of origin access controls have up to 64 characters, and bucket names up to 63. */
const MAX_NAME_PART = 40;
const RANDOM_LENGTH = 8;

/** The emulator deploys a new distribution within a second. */
const DISABLE_TIMEOUT_MS = 10_000;
const DISABLE_POLL_INTERVAL_MS = 200;

export function createDistributionsService(
  getClient: () => CloudFrontClient,
  getS3: () => S3Client,
  originAccess: OriginAccessService,
  protections: ProtectionsService,
) {
  async function listDistributions(): Promise<DistributionDto[]> {
    const distributions = await listTaggedDistributions(getClient());
    return distributions.map(({ summary, tags }) => toDistribution(summary, tags));
  }

  async function countDistributions(): Promise<number> {
    return (await listDistributionSummaries(getClient())).length;
  }

  async function getDistribution(distributionId: string): Promise<DistributionDetailDto> {
    const client = getClient();
    const { Distribution: distribution } = await client.send(
      new GetDistributionCommand({ Id: distributionId }),
    );
    if (!distribution?.DistributionConfig) {
      throw new Error('CloudFront answered without the settings of the distribution.');
    }
    const tags = await readTags(client, distribution.ARN ?? '');
    return toDistributionDetail(distribution, distribution.DistributionConfig, tags);
  }

  async function setEnabled(distributionId: string, isEnabled: boolean): Promise<void> {
    await saveDistribution(getClient, distributionId, (config) => ({
      ...config,
      Enabled: isEnabled,
    }));
  }

  async function deleteDistribution(distributionId: string): Promise<void> {
    await deleteWithETag(
      `Distribution ${distributionId}`,
      async () => (await readConfig(getClient(), distributionId)).eTag,
      (eTag) =>
        getClient().send(new DeleteDistributionCommand({ Id: distributionId, IfMatch: eTag })),
    );
  }

  async function disableAndDelete(distributionId: string): Promise<void> {
    await setEnabled(distributionId, false);
    const deadline = Date.now() + DISABLE_TIMEOUT_MS;
    for (;;) {
      try {
        await deleteDistribution(distributionId);
        return;
      } catch (error) {
        if (!isNotDisabledYet(error) || Date.now() > deadline) throw error;
      }
      await delay(DISABLE_POLL_INTERVAL_MS);
    }
  }

  /** The parts that belong together: all of them stay or none. */
  async function createDistribution(input: CreateDistributionInput): Promise<{ id: string }> {
    const { origin, behavior, grantsOriginAccess } = input;
    const bucketName = origin.kind === 's3' ? bucketNameFromDomain(origin.domainName) : null;
    // Before anything is made: the usual failure is a bucket that doesn't exist
    if (grantsOriginAccess && bucketName) await readBucketPolicy(getS3(), bucketName);
    return withReportedRollback('Delete it by hand.', async (onFailure) => {
      let originAccessControlId = origin.originAccessControlId;
      if (grantsOriginAccess) {
        const label = (bucketName ?? origin.id).replace(/[^\w.-]/g, '-').slice(0, MAX_NAME_PART);
        const name = `oac-${label}-${randomUUID().slice(0, RANDOM_LENGTH)}`;
        const { id } = await originAccess.createOriginAccessControl({
          name,
          description: '',
          originType: bucketName ? 's3' : 'lambda',
          signingBehavior: 'always',
          signingProtocol: 'sigv4',
        });
        onFailure(
          () => originAccess.deleteOriginAccessControl(id),
          `The origin access control ${name} was created and is still there.`,
        );
        originAccessControlId = id;
      }
      const webAclArn = await protections.resolveWebAcl(input.webAcl, onFailure);
      const { Distribution: created } = await getClient().send(
        new CreateDistributionWithTagsCommand({
          DistributionConfigWithTags: {
            DistributionConfig: {
              CallerReference: randomUUID(),
              Comment: input.description,
              Enabled: true,
              IsIPV6Enabled: true,
              Origins: { Quantity: 1, Items: [newOrigin({ ...origin, originAccessControlId })] },
              DefaultCacheBehavior: newDefaultBehavior(behavior),
              WebACLId: webAclArn ?? '',
            },
            Tags: toTagItems({ ...input.tags, ...(input.name && { [NAME_TAG]: input.name }) }),
          },
        }),
      );
      const id = created?.Id ?? '';
      onFailure(
        () => disableAndDelete(id),
        `The distribution ${id} was created and is still there.`,
      );
      if (grantsOriginAccess && bucketName) {
        await grantBucketRead(getS3(), bucketName, { id, arn: created?.ARN ?? '' });
      }
      return { id };
    });
  }

  async function updateSettings(
    distributionId: string,
    { loaded, ...edited }: SettingsEdit,
  ): Promise<void> {
    await saveDistribution(getClient, distributionId, (config) => {
      const merged = mergeChanges(
        'The settings of the distribution',
        { current: toSettings(config), edited, loaded },
        { groups: [['certificateArn', 'minimumProtocolVersion']], lists: ['aliases'] },
      );
      return applySettings(config, merged);
    });
  }

  async function updateTags(distributionId: string, change: TagsChange): Promise<void> {
    const { Distribution: distribution } = await getClient().send(
      new GetDistributionCommand({ Id: distributionId }),
    );
    await changeTags(getClient(), distribution?.ARN ?? '', change);
  }

  return {
    listDistributions,
    countDistributions,
    getDistribution,
    createDistribution,
    setEnabled,
    deleteDistribution,
    updateSettings,
    updateTags,
  };
}

export type DistributionsService = ReturnType<typeof createDistributionsService>;
