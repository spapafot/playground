import {
  type CloudFrontClient,
  type DistributionConfig,
  type DistributionSummary,
  GetDistributionConfigCommand,
  paginateListDistributions,
  UpdateDistributionCommand,
} from '@aws-sdk/client-cloudfront';
import { readEach } from '../../shared/read-each.js';
import type { TagMap } from '../../shared/save-tags.js';
import { isMissing } from '../cloudfront-errors.js';
import { saveWithETag, type VersionedState } from '../save-with-etag.js';
import { readTags } from './distribution-tags.js';

export async function listDistributionSummaries(
  client: CloudFrontClient,
): Promise<DistributionSummary[]> {
  const summaries: DistributionSummary[] = [];
  for await (const page of paginateListDistributions({ client }, {})) {
    summaries.push(...(page.DistributionList?.Items ?? []));
  }
  return summaries;
}

export interface TaggedDistribution {
  summary: DistributionSummary;
  tags: TagMap;
}

export async function listTaggedDistributions(
  client: CloudFrontClient,
): Promise<TaggedDistribution[]> {
  const rows = await readEach(await listDistributionSummaries(client), async (summary) => {
    try {
      return [{ summary, tags: await readTags(client, summary.ARN ?? '') }];
    } catch (error) {
      // Deleted since the list was read
      if (isMissing(error)) return [];
      throw error;
    }
  });
  return rows.flat();
}

export async function readConfig(
  client: CloudFrontClient,
  distributionId: string,
): Promise<VersionedState<DistributionConfig>> {
  const { DistributionConfig: state, ETag: eTag } = await client.send(
    new GetDistributionConfigCommand({ Id: distributionId }),
  );
  if (!state) throw new Error('CloudFront answered without the settings of the distribution.');
  return { state, eTag };
}

/** The one way that Playground saves a distribution. `change` returns the new configuration. */
export async function saveDistribution(
  getClient: () => CloudFrontClient,
  distributionId: string,
  change: (config: DistributionConfig) => DistributionConfig,
): Promise<void> {
  await saveWithETag(
    {
      subject: `Distribution ${distributionId}`,
      read: () => readConfig(getClient(), distributionId),
      write: (config, eTag) =>
        getClient().send(
          new UpdateDistributionCommand({
            Id: distributionId,
            IfMatch: eTag,
            DistributionConfig: config,
          }),
        ),
    },
    change,
  );
}
