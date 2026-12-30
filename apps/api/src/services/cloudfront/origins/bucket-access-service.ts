import { GetBucketPolicyCommand, PutBucketPolicyCommand, type S3Client } from '@aws-sdk/client-s3';
import { GetDistributionCommand, type CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { mergePolicyStatement, type PolicyStatement } from '../../shared/resource-policy.js';
import { invalidInputError, missingPartError } from '../cloudfront-errors.js';

/** "<bucket>.s3.<Region>.amazonaws.com" or "<bucket>.s3.amazonaws.com", without website names. */
const BUCKET_DOMAIN_PATTERN = /^(.+)\.s3(?:\.[a-z0-9-]+)?\.amazonaws\.com$/;
const CLOUDFRONT_PRINCIPAL = 'cloudfront.amazonaws.com';
const NO_POLICY_ERROR = 'NoSuchBucketPolicy';

export interface BucketAccessDto {
  bucketName: string;
  /** The policy that the bucket needs, to copy. Its other statements are not part of it. */
  policy: string;
  /** Whether the bucket already has a statement for this distribution. */
  isGranted: boolean;
}

export function bucketNameFromDomain(domainName: string): string | null {
  return BUCKET_DOMAIN_PATTERN.exec(domainName)?.[1] ?? null;
}

/** A Sid per distribution, so several distributions can read the same bucket. */
export function bucketReadStatement(
  bucketName: string,
  distributionId: string,
  distributionArn: string,
): PolicyStatement {
  return {
    Sid: `AllowCloudFrontServicePrincipal${distributionId}`,
    Effect: 'Allow',
    Principal: { Service: CLOUDFRONT_PRINCIPAL },
    Action: 's3:GetObject',
    Resource: `arn:aws:s3:::${bucketName}/*`,
    Condition: { StringEquals: { 'AWS:SourceArn': distributionArn } },
  };
}

/** Undefined when the bucket has none. Fails for a bucket that doesn't exist. */
export async function readBucketPolicy(
  client: S3Client,
  bucketName: string,
): Promise<string | undefined> {
  try {
    return (await client.send(new GetBucketPolicyCommand({ Bucket: bucketName }))).Policy;
  } catch (error) {
    if ((error as { name?: string }).name === NO_POLICY_ERROR) return undefined;
    throw error;
  }
}

/** Lets the distribution read the bucket. The other statements of its policy stay. */
export async function grantBucketRead(
  client: S3Client,
  bucketName: string,
  distribution: { id: string; arn: string },
): Promise<void> {
  const policy = mergePolicyStatement(
    await readBucketPolicy(client, bucketName),
    bucketReadStatement(bucketName, distribution.id, distribution.arn),
  );
  if (policy === null) return;
  await client.send(new PutBucketPolicyCommand({ Bucket: bucketName, Policy: policy }));
}

/** A statement that somebody pasted has another Sid, so only the principal and the ARN count. */
function allowsDistribution(policyText: string | undefined, distributionArn: string): boolean {
  if (!policyText) return false;
  const { Statement } = JSON.parse(policyText) as { Statement?: unknown };
  const statements = (Array.isArray(Statement) ? Statement : [Statement]) as PolicyStatement[];
  return statements.some((statement) => {
    const text = JSON.stringify(statement ?? {});
    return (
      statement?.Effect === 'Allow' &&
      text.includes(CLOUDFRONT_PRINCIPAL) &&
      text.includes(`"${distributionArn}"`)
    );
  });
}

export function createBucketAccessService(
  getClient: () => CloudFrontClient,
  getS3: () => S3Client,
) {
  async function findBucket(distributionId: string, originId: string) {
    const { Distribution } = await getClient().send(
      new GetDistributionCommand({ Id: distributionId }),
    );
    const origin = Distribution?.DistributionConfig?.Origins?.Items?.find(
      (candidate) => candidate.Id === originId,
    );
    if (!origin) throw missingPartError(`The origin ${originId} does not exist.`);
    const bucketName = bucketNameFromDomain(origin.DomainName ?? '');
    if (!bucketName) throw invalidInputError(`The origin ${originId} is not an S3 bucket.`);
    return { bucketName, arn: Distribution?.ARN ?? '' };
  }

  async function getBucketAccess(
    distributionId: string,
    originId: string,
  ): Promise<BucketAccessDto> {
    const { bucketName, arn } = await findBucket(distributionId, originId);
    const statement = bucketReadStatement(bucketName, distributionId, arn);
    return {
      bucketName,
      policy: mergePolicyStatement(undefined, statement) ?? '',
      isGranted: allowsDistribution(await readBucketPolicy(getS3(), bucketName), arn),
    };
  }

  async function grantBucketAccess(distributionId: string, originId: string): Promise<void> {
    const { bucketName, arn } = await findBucket(distributionId, originId);
    await grantBucketRead(getS3(), bucketName, { id: distributionId, arn });
  }

  return { getBucketAccess, grantBucketAccess };
}

export type BucketAccessService = ReturnType<typeof createBucketAccessService>;
