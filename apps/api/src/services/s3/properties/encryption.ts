import {
  type BlockedEncryptionTypes,
  GetBucketEncryptionCommand,
  PutBucketEncryptionCommand,
  type ServerSideEncryption,
  type ServerSideEncryptionRule,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import { readSetting } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';

const SSE_S3 = 'AES256';
const SSE_KMS = 'aws:kms';
const DSSE_KMS = 'aws:kms:dsse';
const SSE_C = 'SSE-C';
const NOTHING_BLOCKED = 'NONE';
const MAX_KMS_KEY_LENGTH = 2048;
/** What S3 gives a bucket that names no encryption. */
const NEW_BUCKET_ENCRYPTION = { type: SSE_S3, kmsKeyId: null, bucketKeyEnabled: false };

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

/** Only the settings to change; the others stay as they are. */
export const bucketEncryptionChangesSchema = z
  .object({
    type: encryptionTypeSchema,
    /** Belongs to the type, so a request that changes one of them names both. */
    kmsKeyId: z.string().trim().max(MAX_KMS_KEY_LENGTH).nullable(),
    bucketKeyEnabled: z.boolean(),
    isSseCBlocked: z.boolean(),
  })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, { message: 'Provide a setting to change' });

export type BucketEncryptionChanges = z.infer<typeof bucketEncryptionChangesSchema>;

async function readEncryptionRule(
  context: S3Context,
  bucket: string,
): Promise<ServerSideEncryptionRule | undefined> {
  const response = await context.s3().send(new GetBucketEncryptionCommand({ Bucket: bucket }));
  return response.ServerSideEncryptionConfiguration?.Rules?.[0];
}

function toBucketEncryption(rule: ServerSideEncryptionRule | undefined): BucketEncryption | null {
  const defaults = rule?.ApplyServerSideEncryptionByDefault;
  if (!defaults?.SSEAlgorithm) return null;
  return {
    type: defaults.SSEAlgorithm,
    kmsKeyId: defaults.KMSMasterKeyID ?? null,
    bucketKeyEnabled: rule?.BucketKeyEnabled ?? false,
    isSseCBlocked: rule?.BlockedEncryptionTypes?.EncryptionType?.includes(SSE_C) ?? false,
  };
}

function toBlockedEncryptionTypes(isSseCBlocked: boolean): BlockedEncryptionTypes {
  return { EncryptionType: [isSseCBlocked ? SSE_C : NOTHING_BLOCKED] };
}

export async function getEncryption(
  context: S3Context,
  bucket: string,
): Promise<BucketEncryption | null> {
  return toBucketEncryption(await readEncryptionRule(context, bucket));
}

async function putEncryptionRule(
  context: S3Context,
  bucket: string,
  { type, kmsKeyId, bucketKeyEnabled }: Omit<BucketEncryption, 'isSseCBlocked'>,
  blockedTypes: BlockedEncryptionTypes | undefined,
): Promise<void> {
  await context.s3().send(
    new PutBucketEncryptionCommand({
      Bucket: bucket,
      ServerSideEncryptionConfiguration: {
        Rules: [
          {
            ApplyServerSideEncryptionByDefault: {
              SSEAlgorithm: type as ServerSideEncryption,
              KMSMasterKeyID: type === SSE_S3 ? undefined : (kmsKeyId ?? undefined),
            },
            // S3 has no bucket keys for dual-layer encryption
            BucketKeyEnabled: type === DSSE_KMS ? false : bucketKeyEnabled,
            BlockedEncryptionTypes: blockedTypes,
          },
        ],
      },
    }),
  );
}

/** Sets the default encryption of a new bucket. */
export async function setEncryption(
  context: S3Context,
  bucket: string,
  { isSseCBlocked, ...encryption }: BucketEncryptionInput,
): Promise<void> {
  await putEncryptionRule(context, bucket, encryption, toBlockedEncryptionTypes(isSseCBlocked));
}

/** S3 stores these settings together, so a change reads them and writes them back whole. */
export async function changeEncryption(
  context: S3Context,
  bucket: string,
  { isSseCBlocked, ...changes }: BucketEncryptionChanges,
): Promise<void> {
  const rule = await readSetting(() => readEncryptionRule(context, bucket));
  const current = toBucketEncryption(rule ?? undefined) ?? NEW_BUCKET_ENCRYPTION;
  await putEncryptionRule(
    context,
    bucket,
    { ...current, ...changes },
    isSseCBlocked === undefined
      ? rule?.BlockedEncryptionTypes
      : toBlockedEncryptionTypes(isSseCBlocked),
  );
}
