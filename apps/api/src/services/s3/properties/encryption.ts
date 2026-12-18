import {
  GetBucketEncryptionCommand,
  PutBucketEncryptionCommand,
  type ServerSideEncryption,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import type { S3Context } from '../s3-context.js';

const SSE_S3 = 'AES256';
const SSE_KMS = 'aws:kms';
const DSSE_KMS = 'aws:kms:dsse';
const SSE_C = 'SSE-C';
const NOTHING_BLOCKED = 'NONE';
const MAX_KMS_KEY_LENGTH = 2048;

export const encryptionTypeSchema = z.enum([SSE_S3, SSE_KMS, DSSE_KMS]);

export interface BucketEncryption {
  type: string;
  /** Key ARN, ID or alias; null for SSE-S3 and for the default aws/s3 key. */
  kmsKeyId: string | null;
  bucketKeyEnabled: boolean;
  /** Whether uploads with customer-provided keys (SSE-C) are refused. */
  isSseCBlocked: boolean;
}

export const bucketEncryptionSchema = z.object({
  type: encryptionTypeSchema,
  kmsKeyId: z
    .string()
    .trim()
    .max(MAX_KMS_KEY_LENGTH)
    .nullish()
    .transform((value) => value || null),
  bucketKeyEnabled: z.boolean(),
  isSseCBlocked: z.boolean(),
});

export type BucketEncryptionInput = z.infer<typeof bucketEncryptionSchema>;

export async function getEncryption(
  context: S3Context,
  bucket: string,
): Promise<BucketEncryption | null> {
  const response = await context.s3().send(new GetBucketEncryptionCommand({ Bucket: bucket }));
  const rule = response.ServerSideEncryptionConfiguration?.Rules?.[0];
  const defaults = rule?.ApplyServerSideEncryptionByDefault;
  if (!defaults?.SSEAlgorithm) return null;
  return {
    type: defaults.SSEAlgorithm,
    kmsKeyId: defaults.KMSMasterKeyID ?? null,
    bucketKeyEnabled: rule?.BucketKeyEnabled ?? false,
    isSseCBlocked: rule?.BlockedEncryptionTypes?.EncryptionType?.includes(SSE_C) ?? false,
  };
}

export async function setEncryption(
  context: S3Context,
  bucket: string,
  input: BucketEncryptionInput,
): Promise<void> {
  const usesKms = input.type !== SSE_S3;
  await context.s3().send(
    new PutBucketEncryptionCommand({
      Bucket: bucket,
      ServerSideEncryptionConfiguration: {
        Rules: [
          {
            ApplyServerSideEncryptionByDefault: {
              SSEAlgorithm: input.type as ServerSideEncryption,
              KMSMasterKeyID: usesKms ? (input.kmsKeyId ?? undefined) : undefined,
            },
            // S3 has no bucket keys for dual-layer encryption
            BucketKeyEnabled: input.type === DSSE_KMS ? false : input.bucketKeyEnabled,
            BlockedEncryptionTypes: {
              EncryptionType: [input.isSseCBlocked ? SSE_C : NOTHING_BLOCKED],
            },
          },
        ],
      },
    }),
  );
}
