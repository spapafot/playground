import { DescribeStreamSummaryCommand } from '@aws-sdk/client-kinesis';
import { DescribeKeyCommand } from '@aws-sdk/client-kms';
import { GetBucketEncryptionCommand } from '@aws-sdk/client-s3';
import type { FirehoseContext } from './firehose-common.js';
import type { StreamUsage } from './stream-permissions.js';

/** The ARNs of the keys that a stream needs. */
export interface StreamKeys {
  buckets: string[];
  source: string[];
}

/** Undefined when AWS answers with one of these errors, which say that there is nothing to read. */
async function readUnless<Result>(
  errorNames: readonly string[],
  read: () => Promise<Result>,
): Promise<Result | undefined> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof Error && errorNames.includes(error.name)) return undefined;
    throw error;
  }
}

/** The key that a bucket encrypts new objects with when a delivery names none. */
async function readBucketKeyId(
  context: FirehoseContext,
  bucket: string,
): Promise<string | undefined> {
  const answer = await readUnless(
    ['NoSuchBucket', 'ServerSideEncryptionConfigurationNotFoundError'],
    () => context.s3().send(new GetBucketEncryptionCommand({ Bucket: bucket })),
  );
  const [rule] = answer?.ServerSideEncryptionConfiguration?.Rules ?? [];
  return rule?.ApplyServerSideEncryptionByDefault?.KMSMasterKeyID;
}

async function readSourceKeyId(
  context: FirehoseContext,
  streamArn: string,
): Promise<string | undefined> {
  const answer = await readUnless(['ResourceNotFoundException'], () =>
    context.kinesis().send(new DescribeStreamSummaryCommand({ StreamARN: streamArn })),
  );
  return answer?.StreamDescriptionSummary?.KeyId;
}

/**
 * A policy needs the ARN of a key, but a bucket or a stream can name it by its ID or an alias. The
 * keys of AWS are left out: every role of the account may use them through their service.
 */
async function resolveKeys(
  context: FirehoseContext,
  keyIds: Array<string | undefined>,
): Promise<string[]> {
  const known = [...new Set(keyIds.filter((keyId) => keyId !== undefined))];
  const answers = await Promise.all(
    known.map((keyId) =>
      readUnless(['NotFoundException'], () =>
        context.kms().send(new DescribeKeyCommand({ KeyId: keyId })),
      ),
    ),
  );
  const arns = answers.flatMap((answer) =>
    answer?.KeyMetadata?.KeyManager === 'CUSTOMER' ? [answer.KeyMetadata.Arn ?? ''] : [],
  );
  return [...new Set(arns)];
}

export async function readStreamKeys(
  context: FirehoseContext,
  { deliveries, sourceStreamArn }: StreamUsage,
): Promise<StreamKeys> {
  const [bucketKeyIds, sourceKeyId] = await Promise.all([
    Promise.all(
      deliveries.map(({ bucket, kmsKeyArn }) => kmsKeyArn ?? readBucketKeyId(context, bucket)),
    ),
    sourceStreamArn === null ? undefined : readSourceKeyId(context, sourceStreamArn),
  ]);
  const [buckets, source] = await Promise.all([
    resolveKeys(context, bucketKeyIds),
    resolveKeys(context, [sourceKeyId]),
  ]);
  return { buckets, source };
}
