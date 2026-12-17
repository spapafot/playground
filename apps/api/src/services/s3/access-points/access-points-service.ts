import {
  CreateAccessPointCommand,
  DeleteAccessPointCommand,
  DeleteAccessPointPolicyCommand,
  GetAccessPointCommand,
  GetAccessPointPolicyCommand,
  GetAccessPointPolicyStatusCommand,
  ListAccessPointsCommand,
  PutAccessPointPolicyCommand,
  type AccessPoint,
  type GetAccessPointCommandOutput,
} from '@aws-sdk/client-s3-control';
import { getControlTags, setControlTags } from '../shared/control-tags.js';
import {
  toPublicAccessBlock,
  toSdkPublicAccessBlock,
  type PublicAccessBlock,
} from '../shared/public-access-block.js';
import {
  collectPages,
  hasErrorName,
  nullWhenMissing,
  toIso,
  toOptionalS3Tags,
  type TagMap,
} from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';

const NO_POLICY_ERROR = 'NoSuchAccessPointPolicy';
// ListAccessPoints answers this 400 message instead of an empty page for an unknown bucket
const UNKNOWN_BUCKET_MESSAGE = 'No access point attached to this bucket';

export type NetworkOrigin = 'Internet' | 'VPC';

export interface AccessPointSummary {
  name: string;
  bucket: string;
  bucketAccountId: string | null;
  networkOrigin: NetworkOrigin;
  vpcId: string | null;
  alias: string | null;
  arn: string;
}

export interface AccessPointDetail extends AccessPointSummary {
  creationDate: string | null;
  publicAccessBlock: PublicAccessBlock;
  /** The access point policy as JSON text, or null when there is none. */
  policy: string | null;
  /** Whether S3 counts the policy as public. False without a policy. */
  isPolicyPublic: boolean;
  tags: TagMap;
}

export interface CreateAccessPointInput {
  name: string;
  bucket: string;
  vpcId?: string;
  publicAccessBlock: PublicAccessBlock;
  policy?: string;
  tags?: TagMap;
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
  };
}

export async function listAccessPoints(
  context: S3AreaContext,
  bucket?: string,
): Promise<AccessPointSummary[]> {
  const AccountId = await context.accountId();
  try {
    const accessPoints = await collectPages(async (NextToken) => {
      const page = await context
        .s3Control()
        .send(new ListAccessPointsCommand({ AccountId, Bucket: bucket, NextToken }));
      return { items: page.AccessPointList, nextToken: page.NextToken };
    });
    return accessPoints.map(toAccessPointSummary);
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
  const [policy, tags] = await Promise.all([
    getPolicy(context, name),
    getControlTags(context, summary.arn),
  ]);
  return {
    ...summary,
    creationDate: toIso(accessPoint.CreationDate),
    publicAccessBlock: toPublicAccessBlock(accessPoint.PublicAccessBlockConfiguration),
    policy: policy?.text ?? null,
    isPolicyPublic: policy?.isPublic ?? false,
    tags,
  };
}

export async function putAccessPointPolicy(
  context: S3AreaContext,
  name: string,
  policy: string,
): Promise<void> {
  const AccountId = await context.accountId();
  await context
    .s3Control()
    .send(new PutAccessPointPolicyCommand({ AccountId, Name: name, Policy: policy }));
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
  tags: TagMap,
): Promise<void> {
  const AccountId = await context.accountId();
  const accessPoint = await context
    .s3Control()
    .send(new GetAccessPointCommand({ AccountId, Name: name }));
  await setControlTags(context, accessPoint.AccessPointArn ?? '', tags);
}
