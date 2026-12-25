import {
  type CORSRule,
  DeleteBucketCorsCommand,
  DeleteBucketPolicyCommand,
  GetBucketAclCommand,
  GetBucketCorsCommand,
  GetBucketOwnershipControlsCommand,
  GetBucketPolicyCommand,
  GetBucketPolicyStatusCommand,
  GetPublicAccessBlockCommand,
  type ObjectOwnership,
  PutBucketAclCommand,
  PutBucketCorsCommand,
  PutBucketOwnershipControlsCommand,
  PutBucketPolicyCommand,
  PutPublicAccessBlockCommand,
} from '@aws-sdk/client-s3';
import { assertLoadedPolicy, assertLoadedState } from '../../shared/loaded-state.js';
import {
  type AccessControlList,
  type AclGrant,
  BUCKET_ACL_PERMISSIONS,
  toAccessControlList,
  toAccessControlPolicy,
} from '../s3-acl.js';
import { loadSection, readSetting, type Section } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { type BucketAccess, summarizeAccess } from './access-summary.js';

export interface PublicAccessBlock {
  blockPublicAcls: boolean;
  ignorePublicAcls: boolean;
  blockPublicPolicy: boolean;
  restrictPublicBuckets: boolean;
}

export interface BucketPermissions {
  /** Derived from the other sections; null when one of them could not be read. */
  access: BucketAccess | null;
  publicAccessBlock: Section<PublicAccessBlock | null>;
  policy: Section<string | null>;
  ownership: Section<string | null>;
  acl: Section<AccessControlList>;
  cors: Section<string | null>;
}

const BLOCK_NOTHING: PublicAccessBlock = {
  blockPublicAcls: false,
  ignorePublicAcls: false,
  blockPublicPolicy: false,
  restrictPublicBuckets: false,
};
const EMPTY_ACL: AccessControlList = { ownerId: null, grants: [] };

async function getPublicAccessBlock(
  context: S3Context,
  bucket: string,
): Promise<PublicAccessBlock | null> {
  const response = await context.s3().send(new GetPublicAccessBlockCommand({ Bucket: bucket }));
  const configuration = response.PublicAccessBlockConfiguration;
  if (!configuration) return null;
  return {
    blockPublicAcls: configuration.BlockPublicAcls ?? false,
    ignorePublicAcls: configuration.IgnorePublicAcls ?? false,
    blockPublicPolicy: configuration.BlockPublicPolicy ?? false,
    restrictPublicBuckets: configuration.RestrictPublicBuckets ?? false,
  };
}

async function getPolicy(context: S3Context, bucket: string): Promise<string | null> {
  const response = await context.s3().send(new GetBucketPolicyCommand({ Bucket: bucket }));
  return response.Policy ?? null;
}

async function isPolicyPublic(context: S3Context, bucket: string): Promise<boolean> {
  const response = await context.s3().send(new GetBucketPolicyStatusCommand({ Bucket: bucket }));
  return response.PolicyStatus?.IsPublic ?? false;
}

async function getOwnership(context: S3Context, bucket: string): Promise<string | null> {
  const response = await context
    .s3()
    .send(new GetBucketOwnershipControlsCommand({ Bucket: bucket }));
  return response.OwnershipControls?.Rules?.[0]?.ObjectOwnership ?? null;
}

async function getAcl(context: S3Context, bucket: string): Promise<AccessControlList> {
  const response = await context.s3().send(new GetBucketAclCommand({ Bucket: bucket }));
  return toAccessControlList(response.Owner, response.Grants, BUCKET_ACL_PERMISSIONS);
}

async function getCors(context: S3Context, bucket: string): Promise<string | null> {
  const response = await context.s3().send(new GetBucketCorsCommand({ Bucket: bucket }));
  return response.CORSRules ? JSON.stringify(response.CORSRules) : null;
}

export async function getBucketPermissions(
  context: S3Context,
  bucket: string,
): Promise<BucketPermissions> {
  const [publicAccessBlock, policy, policyStatus, ownership, acl, cors] = await Promise.all([
    loadSection(() => getPublicAccessBlock(context, bucket), null),
    loadSection(() => getPolicy(context, bucket), null),
    loadSection(() => isPolicyPublic(context, bucket), false),
    loadSection(() => getOwnership(context, bucket), null),
    loadSection(() => getAcl(context, bucket), EMPTY_ACL),
    loadSection(() => getCors(context, bucket), null),
  ]);
  const access =
    publicAccessBlock.status === 'ok' &&
    policyStatus.status === 'ok' &&
    ownership.status === 'ok' &&
    acl.status === 'ok'
      ? summarizeAccess({
          publicAccessBlock: publicAccessBlock.value,
          isPolicyPublic: policyStatus.value,
          ownership: ownership.value,
          acl: acl.value,
        })
      : null;
  return { access, publicAccessBlock, policy, ownership, acl, cors };
}

export async function setPublicAccessBlock(
  context: S3Context,
  bucket: string,
  settings: PublicAccessBlock,
): Promise<void> {
  await context.s3().send(
    new PutPublicAccessBlockCommand({
      Bucket: bucket,
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: settings.blockPublicAcls,
        IgnorePublicAcls: settings.ignorePublicAcls,
        BlockPublicPolicy: settings.blockPublicPolicy,
        RestrictPublicBuckets: settings.restrictPublicBuckets,
      },
    }),
  );
}

/** S3 stores the four settings together, so a change reads them and writes them back whole. */
export async function changePublicAccessBlock(
  context: S3Context,
  bucket: string,
  changes: Partial<PublicAccessBlock>,
): Promise<void> {
  const current = await readSetting(() => getPublicAccessBlock(context, bucket));
  await setPublicAccessBlock(context, bucket, { ...BLOCK_NOTHING, ...current, ...changes });
}

/** Replaces the policy. Loaded is the one the page last read, and a newer one is not replaced. */
export async function setBucketPolicy(
  context: S3Context,
  bucket: string,
  policy: string,
  loaded?: string | null,
): Promise<void> {
  if (loaded !== undefined) {
    const current = await readSetting(() => getPolicy(context, bucket));
    assertLoadedPolicy(`The policy of the bucket "${bucket}"`, loaded, current);
  }
  await context.s3().send(new PutBucketPolicyCommand({ Bucket: bucket, Policy: policy }));
}

export async function deleteBucketPolicy(context: S3Context, bucket: string): Promise<void> {
  await context.s3().send(new DeleteBucketPolicyCommand({ Bucket: bucket }));
}

export async function setObjectOwnership(
  context: S3Context,
  bucket: string,
  ownership: ObjectOwnership,
): Promise<void> {
  await context.s3().send(
    new PutBucketOwnershipControlsCommand({
      Bucket: bucket,
      OwnershipControls: { Rules: [{ ObjectOwnership: ownership }] },
    }),
  );
}

export async function setBucketAcl(
  context: S3Context,
  bucket: string,
  grants: AclGrant[],
  loaded?: AccessControlList,
): Promise<void> {
  // S3 wants the owner repeated in the policy, and only S3 knows its canonical ID
  const { Owner: owner = {}, Grants: currentGrants } = await context
    .s3()
    .send(new GetBucketAclCommand({ Bucket: bucket }));
  assertLoadedState(
    `The access control list of the bucket "${bucket}"`,
    loaded,
    toAccessControlList(owner, currentGrants, BUCKET_ACL_PERMISSIONS),
  );
  await context.s3().send(
    new PutBucketAclCommand({
      Bucket: bucket,
      AccessControlPolicy: toAccessControlPolicy(owner, grants, BUCKET_ACL_PERMISSIONS),
    }),
  );
}

/** Replaces the CORS rules; an empty list removes the configuration, which S3 won't store empty. */
export async function setBucketCors(
  context: S3Context,
  bucket: string,
  rules: CORSRule[],
  loaded?: string | null,
): Promise<void> {
  if (loaded !== undefined) {
    const current = await readSetting(() => getCors(context, bucket));
    assertLoadedPolicy(`The CORS configuration of the bucket "${bucket}"`, loaded, current);
  }
  if (rules.length === 0) {
    await context.s3().send(new DeleteBucketCorsCommand({ Bucket: bucket }));
    return;
  }
  await context
    .s3()
    .send(new PutBucketCorsCommand({ Bucket: bucket, CORSConfiguration: { CORSRules: rules } }));
}
