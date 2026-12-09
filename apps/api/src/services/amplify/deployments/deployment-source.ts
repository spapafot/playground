import { GetBucketPolicyCommand, PutBucketPolicyCommand, type S3Client } from '@aws-sdk/client-s3';
import { mergePolicyStatement, type PolicyStatement } from '../../shared/resource-policy.js';
import type { SourceUrlTypeDto } from './job-mappers.js';

const S3_SCHEME = 's3://';
const PREFIX_SEPARATOR = '/';
// AWS's general purpose bucket names: 3 to 63 lowercase letters, digits, "." and "-"
const BUCKET_NAME_PATTERN = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const AMPLIFY_SERVICE_PRINCIPAL = 'amplify.amazonaws.com';
/** Fixed Sids, so a second deployment from the same bucket changes nothing. */
export const GET_OBJECT_STATEMENT_ID = 'AmplifyHostingGetObject';
export const LIST_BUCKET_STATEMENT_ID = 'AmplifyHostingListBucket';

export interface S3Location {
  bucket: string;
  /** The object key or prefix after the bucket; "" for the bucket's root. */
  key: string;
}

/** Splits s3://<bucket>/<key>; null when the URL is not an S3 location with a valid bucket. */
export function parseS3Location(sourceUrl: string): S3Location | null {
  if (!sourceUrl.startsWith(S3_SCHEME)) return null;
  const path = sourceUrl.slice(S3_SCHEME.length);
  const separatorIndex = path.indexOf(PREFIX_SEPARATOR);
  const bucket = separatorIndex === -1 ? path : path.slice(0, separatorIndex);
  const key = separatorIndex === -1 ? '' : path.slice(separatorIndex + 1);
  if (!BUCKET_NAME_PATTERN.test(bucket)) return null;
  return { bucket, key };
}

/**
 * The emulator refuses a BUCKET_PREFIX source that does not end with "/" ("The s3 sourceUrl
 * must end with '/'"), so s3://<bucket>/<prefix> and s3://<bucket> get one.
 */
export function normalizeSourceUrl(sourceUrl: string, sourceUrlType: SourceUrlTypeDto): string {
  if (sourceUrlType !== 'BUCKET_PREFIX' || sourceUrl.endsWith(PREFIX_SEPARATOR)) return sourceUrl;
  return `${sourceUrl}${PREFIX_SEPARATOR}`;
}

/** What the console's bucket policy lets Amplify do: read the objects and list the prefix. */
export function amplifyReadStatements(bucket: string): PolicyStatement[] {
  const principal = { Service: AMPLIFY_SERVICE_PRINCIPAL };
  return [
    {
      Sid: GET_OBJECT_STATEMENT_ID,
      Effect: 'Allow',
      Principal: principal,
      Action: 's3:GetObject',
      Resource: `arn:aws:s3:::${bucket}/*`,
    },
    {
      Sid: LIST_BUCKET_STATEMENT_ID,
      Effect: 'Allow',
      Principal: principal,
      Action: 's3:ListBucket',
      Resource: `arn:aws:s3:::${bucket}`,
    },
  ];
}

async function readBucketPolicy(s3: S3Client, bucket: string): Promise<string | undefined> {
  try {
    const { Policy: policy } = await s3.send(new GetBucketPolicyCommand({ Bucket: bucket }));
    return policy;
  } catch (error) {
    if (error instanceof Error && error.name === 'NoSuchBucketPolicy') return undefined;
    throw error;
  }
}

/**
 * Without these statements StartDeployment from the bucket is an UnauthorizedException. The
 * bucket's other statements stay, and the policy is only written when a statement is missing.
 */
export async function allowAmplifyToReadBucket(s3: S3Client, bucket: string): Promise<void> {
  let policy = await readBucketPolicy(s3, bucket);
  let changed = false;
  for (const statement of amplifyReadStatements(bucket)) {
    const merged = mergePolicyStatement(policy, statement);
    if (merged === null) continue;
    policy = merged;
    changed = true;
  }
  if (!changed || policy === undefined) return;
  await s3.send(new PutBucketPolicyCommand({ Bucket: bucket, Policy: policy }));
}
