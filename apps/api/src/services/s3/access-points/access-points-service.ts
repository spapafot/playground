import {
  CreateAccessPointCommand,
  DeleteAccessPointCommand,
  DeleteAccessPointPolicyCommand,
  GetAccessPointCommand,
  GetAccessPointPolicyCommand,
  GetAccessPointPolicyStatusCommand,
  ListAccessPointsCommand,
  ListAccessPointsForDirectoryBucketsCommand,
  PutAccessPointPolicyCommand,
  type AccessPoint,
  type GetAccessPointCommandOutput,
} from '@aws-sdk/client-s3-control';
import { getControlTags, setControlTags } from '../shared/control-tags.js';
import { isDirectoryBucketName } from '../shared/directory-bucket-name.js';
import {
  getAccessPointScope,
  hasScope,
  toSdkScope,
  type AccessPointScope,
} from './access-point-scope.js';
import {
  toPublicAccessBlock,
  toSdkPublicAccessBlock,
  type PublicAccessBlock,
} from '../shared/public-access-block.js';
import {
  collectPages,
  assertPolicyUnchanged,
  hasErrorName,
  nullWhenMissing,
  toIso,
  toOptionalS3Tags,
  type TagMap,
} from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import { getAccountPublicAccessBlock } from '../account-settings/account-settings-service.js';
import type { TagsChange } from '../../shared/save-tags.js';

const NO_POLICY_ERROR = 'NoSuchAccessPointPolicy';
const ACCESS_DENIED_ERROR = 'AccessDenied';
// ListAccessPoints answers this 400 message instead of an empty page for an unknown bucket
const UNKNOWN_BUCKET_MESSAGE = 'No access point attached to this bucket';

// Access points of directory buckets have "s3express" ARNs
const DIRECTORY_ARN_PATTERN = /^arn:[^:]+:s3express:/;

export type NetworkOrigin = 'Internet' | 'VPC';
export type AccessPointBucketType = 'general-purpose' | 'directory';

export interface AccessPointSummary {
  name: string;
  bucket: string;
  bucketAccountId: string | null;
  networkOrigin: NetworkOrigin;
  vpcId: string | null;
  alias: string | null;
  arn: string;
  bucketType: AccessPointBucketType;
}

export interface AccessPointDetail extends AccessPointSummary {
  creationDate: string | null;
  publicAccessBlock: PublicAccessBlock;
  /** The access point policy as JSON text, or null when there is none. */
  policy: string | null;
  /** Whether S3 counts the policy as public. False without a policy. */
  isPolicyPublic: boolean;
  tags: TagMap;
  /** What the access point allows in its directory bucket; null for general purpose buckets. */
  scope: AccessPointScope | null;
}

export interface CreateAccessPointInput {
  name: string;
  bucket: string;
  vpcId?: string;
  publicAccessBlock: PublicAccessBlock;
  policy?: string;
  tags?: TagMap;
  /** Only for directory buckets. */
  scope?: AccessPointScope;
}

export function toAccessPointSummary(
  accessPoint: AccessPoint | GetAccessPointCommandOutput,
): AccessPointSummary {
  return {
    name: accessPoint.Name ?? '',
    bucket: accessPoint.Bucket ?? '',
    bucketAccountId: accessPoint.BucketAccountId ?? null,
    networkOrigin: accessPoint.NetworkOrigin === 'VPC' ? 'VPC' : 'Internet',
    vpcId: accessPoint.VpcConfiguration?.VpcId ?? null,
    alias: accessPoint.Alias ?? null,
    arn: accessPoint.AccessPointArn ?? '',
    bucketType: DIRECTORY_ARN_PATTERN.test(accessPoint.AccessPointArn ?? '')
      ? 'directory'
      : 'general-purpose',
  };
}

export async function listAccessPoints(
  context: S3AreaContext,
  bucket?: string,
): Promise<AccessPointSummary[]> {
  const AccountId = await context.accountId();
  const client = context.s3Control();
  // As in AWS, ListAccessPoints covers general purpose buckets only: the access points of
  // directory buckets come from ListAccessPointsForDirectoryBuckets
  const listGeneralPurpose = () =>
    collectPages(async (NextToken) => {
      const page = await client.send(
        new ListAccessPointsCommand({ AccountId, Bucket: bucket, NextToken }),
      );
      return { items: page.AccessPointList, nextToken: page.NextToken };
    });
  const listDirectory = () =>
    collectPages(async (NextToken) => {
      const page = await client.send(
        new ListAccessPointsForDirectoryBucketsCommand({
          AccountId,
          DirectoryBucket: bucket,
          NextToken,
        }),
      );
      return { items: page.AccessPointList, nextToken: page.NextToken };
    });
  try {
    if (bucket !== undefined) {
      const accessPoints = isDirectoryBucketName(bucket)
        ? await listDirectory()
        : await listGeneralPurpose();
      return accessPoints.map(toAccessPointSummary);
    }
    const [generalPurpose, directory] = await Promise.all([listGeneralPurpose(), listDirectory()]);
    return [...generalPurpose, ...directory].map(toAccessPointSummary);
  } catch (error) {
    if (error instanceof Error && error.message === UNKNOWN_BUCKET_MESSAGE) return [];
    throw error;
  }
}

async function getPolicy(context: S3AreaContext, name: string) {
  const AccountId = await context.accountId();
  const client = context.s3Control();
  return nullWhenMissing(
    async () => {
      const [policy, status] = await Promise.all([
        client.send(new GetAccessPointPolicyCommand({ AccountId, Name: name })),
        client.send(new GetAccessPointPolicyStatusCommand({ AccountId, Name: name })),
      ]);
      return { text: policy.Policy ?? null, isPublic: status.PolicyStatus?.IsPublic ?? false };
    },
    (error) => hasErrorName(error, NO_POLICY_ERROR),
  );
}

export async function getAccessPoint(
  context: S3AreaContext,
  name: string,
): Promise<AccessPointDetail> {
  const AccountId = await context.accountId();
  const accessPoint = await context
    .s3Control()
    .send(new GetAccessPointCommand({ AccountId, Name: name }));
  const summary = toAccessPointSummary(accessPoint);
  const [policy, tags, scope] = await Promise.all([
    getPolicy(context, name),
    getControlTags(context, summary.arn),
    summary.bucketType === 'directory' ? getAccessPointScope(context, name) : null,
  ]);
  return {
    ...summary,
    creationDate: toIso(accessPoint.CreationDate),
    publicAccessBlock: toPublicAccessBlock(accessPoint.PublicAccessBlockConfiguration),
    policy: policy?.text ?? null,
    isPolicyPublic: policy?.isPublic ?? false,
    tags,
    scope,
  };
}

const BLOCK_PUBLIC_POLICY_LABEL =
  '"Block public access to buckets and objects granted through new public bucket or access ' +
  'point policies"';

/**
 * S3 answers a public policy that Block Public Access blocks with a bare "Access Denied". This
 * names the setting that blocks it: the access point's own, or the account's.
 */
async function explainRefusedPolicy(
  context: S3AreaContext,
  name: string,
  error: Error,
): Promise<Error> {
  const AccountId = await context.accountId();
  const accessPoint = await context
    .s3Control()
    .send(new GetAccessPointCommand({ AccountId, Name: name }));
  const withMessage = (message: string) => Object.assign(error, { message });
  if (toPublicAccessBlock(accessPoint.PublicAccessBlockConfiguration).blockPublicPolicy) {
    return withMessage(
      `This access point blocks public policies: its Block Public Access setting ` +
        `${BLOCK_PUBLIC_POLICY_LABEL} is on, and it can't be changed after the access point is ` +
        'created. Remove the statements that grant public access.',
    );
  }
  if ((await getAccountPublicAccessBlock(context)).blockPublicPolicy) {
    return withMessage(
      `Block Public Access settings for this account block public policies: ` +
        `${BLOCK_PUBLIC_POLICY_LABEL} is on. Turn it off for the account, or remove the ` +
        'statements that grant public access.',
    );
  }
  return error;
}

export async function putAccessPointPolicy(
  context: S3AreaContext,
  name: string,
  policy: string,
  loaded?: string | null,
): Promise<void> {
  await assertPolicyUnchanged(`The policy of the access point "${name}"`, loaded, async () => {
    const current = await getPolicy(context, name);
    return current?.text ?? null;
  });
  const AccountId = await context.accountId();
  try {
    await context
      .s3Control()
      .send(new PutAccessPointPolicyCommand({ AccountId, Name: name, Policy: policy }));
  } catch (error) {
    if (!(error instanceof Error) || !hasErrorName(error, ACCESS_DENIED_ERROR)) throw error;
    throw await explainRefusedPolicy(context, name, error);
  }
}

export async function deleteAccessPointPolicy(context: S3AreaContext, name: string): Promise<void> {
  const AccountId = await context.accountId();
  await context.s3Control().send(new DeleteAccessPointPolicyCommand({ AccountId, Name: name }));
}

export async function deleteAccessPoint(context: S3AreaContext, name: string): Promise<void> {
  const AccountId = await context.accountId();
  await context.s3Control().send(new DeleteAccessPointCommand({ AccountId, Name: name }));
}

export async function createAccessPoint(
  context: S3AreaContext,
  input: CreateAccessPointInput,
): Promise<AccessPointDetail> {
  const AccountId = await context.accountId();
  await context.s3Control().send(
    new CreateAccessPointCommand({
      AccountId,
      Name: input.name,
      Bucket: input.bucket,
      VpcConfiguration: input.vpcId ? { VpcId: input.vpcId } : undefined,
      PublicAccessBlockConfiguration: toSdkPublicAccessBlock(input.publicAccessBlock),
      Tags: toOptionalS3Tags(input.tags),
      Scope: hasScope(input.scope) ? toSdkScope(input.scope) : undefined,
    }),
  );
  if (input.policy) {
    try {
      await putAccessPointPolicy(context, input.name, input.policy);
    } catch (error) {
      // The form reports one result, so a refused policy must not leave half of it behind
      await deleteAccessPoint(context, input.name);
      throw error;
    }
  }
  return getAccessPoint(context, input.name);
}

export async function setAccessPointTags(
  context: S3AreaContext,
  name: string,
  change: TagsChange,
): Promise<void> {
  const AccountId = await context.accountId();
  const accessPoint = await context
    .s3Control()
    .send(new GetAccessPointCommand({ AccountId, Name: name }));
  await setControlTags(context, accessPoint.AccessPointArn ?? '', change);
}
