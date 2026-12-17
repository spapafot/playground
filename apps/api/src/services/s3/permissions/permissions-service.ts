import {
  GetBucketCorsCommand,
  GetBucketOwnershipControlsCommand,
  GetBucketPolicyCommand,
  GetPublicAccessBlockCommand,
} from '@aws-sdk/client-s3';
import { loadSection, type Section } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';

export interface PublicAccessBlock {
  blockPublicAcls: boolean;
  ignorePublicAcls: boolean;
  blockPublicPolicy: boolean;
  restrictPublicBuckets: boolean;
}

export interface BucketPermissions {
  publicAccessBlock: Section<PublicAccessBlock | null>;
  policy: Section<string | null>;
  ownership: Section<string | null>;
  cors: Section<string | null>;
}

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

async function getOwnership(context: S3Context, bucket: string): Promise<string | null> {
  const response = await context
    .s3()
    .send(new GetBucketOwnershipControlsCommand({ Bucket: bucket }));
  return response.OwnershipControls?.Rules?.[0]?.ObjectOwnership ?? null;
}

async function getCors(context: S3Context, bucket: string): Promise<string | null> {
  const response = await context.s3().send(new GetBucketCorsCommand({ Bucket: bucket }));
  return response.CORSRules ? JSON.stringify(response.CORSRules) : null;
}

export async function getBucketPermissions(
  context: S3Context,
  bucket: string,
): Promise<BucketPermissions> {
  const [publicAccessBlock, policy, ownership, cors] = await Promise.all([
    loadSection(() => getPublicAccessBlock(context, bucket), null),
    loadSection(() => getPolicy(context, bucket), null),
    loadSection(() => getOwnership(context, bucket), null),
    loadSection(() => getCors(context, bucket), null),
  ]);
  return { publicAccessBlock, policy, ownership, cors };
}
