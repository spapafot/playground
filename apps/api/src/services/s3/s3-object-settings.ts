import type { PutObjectCommandInput, ServerSideEncryption } from '@aws-sdk/client-s3';
import { z } from 'zod';
import { encryptionTypeSchema } from './properties/encryption.js';
import { isDirectoryBucketName } from './shared/directory-bucket-name.js';

/** The settings an object gets when it is written: at upload, and again on every edit by copy. */

export const storageClassSchema = z.enum([
  'STANDARD',
  'INTELLIGENT_TIERING',
  'STANDARD_IA',
  'ONEZONE_IA',
  'GLACIER_IR',
  'GLACIER',
  'DEEP_ARCHIVE',
  'REDUCED_REDUNDANCY',
]);

export const encryptionSchema = z.object({
  type: encryptionTypeSchema,
  kmsKeyId: z
    .string()
    .trim()
    .nullish()
    .transform((value) => value || null),
  bucketKeyEnabled: z.boolean(),
});

export interface EncryptionInput {
  type: string;
  kmsKeyId: string | null;
  bucketKeyEnabled: boolean;
}

const SYSTEM_METADATA_PARAMS = {
  'Cache-Control': 'CacheControl',
  'Content-Disposition': 'ContentDisposition',
  'Content-Encoding': 'ContentEncoding',
  'Content-Language': 'ContentLanguage',
  'Content-Type': 'ContentType',
  'x-amz-website-redirect-location': 'WebsiteRedirectLocation',
} as const;
const EXPIRES_HEADER = 'Expires';

const SYSTEM_METADATA_KEYS = [
  ...(Object.keys(SYSTEM_METADATA_PARAMS) as (keyof typeof SYSTEM_METADATA_PARAMS)[]),
  EXPIRES_HEADER,
] as const;

// Metadata travels in HTTP headers; S3 hands anything beyond ASCII back in an encoded form
const PRINTABLE_ASCII = /^[\x20-\x7e]*$/;
const HEADER_NAME = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
const metadataValueSchema = z.string().regex(PRINTABLE_ASCII, 'Use US-ASCII characters only');

export const metadataSchema = z.object({
  system: z
    .partialRecord(z.enum(SYSTEM_METADATA_KEYS), metadataValueSchema)
    .default({})
    .refine(
      (system) => !system.Expires || !Number.isNaN(Date.parse(system.Expires)),
      'Expires must be a date',
    ),
  /** Without the "x-amz-meta-" prefix. */
  user: z
    .record(z.string().regex(HEADER_NAME, 'Not a valid metadata key'), metadataValueSchema)
    .default({}),
});

export interface MetadataInput {
  /** By header name, for example Cache-Control. */
  system: Record<string, string>;
  user: Record<string, string>;
}

/** The encryption parameters of a write into `bucket`. */
export function toEncryptionParams(encryption: EncryptionInput, bucket: string) {
  const usesKms = encryption.type !== 'AES256';
  // Only SSE-KMS knows bucket keys. S3 sets them for directory buckets itself: always on for
  // uploads, and not supported for copies.
  const choosesBucketKey = encryption.type === 'aws:kms' && !isDirectoryBucketName(bucket);
  return {
    ServerSideEncryption: encryption.type as ServerSideEncryption,
    SSEKMSKeyId: usesKms ? (encryption.kmsKeyId ?? undefined) : undefined,
    BucketKeyEnabled: choosesBucketKey ? encryption.bucketKeyEnabled : undefined,
  };
}

export function toMetadataParams({
  system,
  user,
}: MetadataInput): Pick<
  PutObjectCommandInput,
  'Metadata' | 'Expires' | (typeof SYSTEM_METADATA_PARAMS)[keyof typeof SYSTEM_METADATA_PARAMS]
> {
  const params: ReturnType<typeof toMetadataParams> = { Metadata: user };
  for (const [header, param] of Object.entries(SYSTEM_METADATA_PARAMS)) {
    const value = system[header];
    if (value) params[param] = value;
  }
  const expires = system[EXPIRES_HEADER];
  if (expires) params.Expires = new Date(expires);
  return params;
}
