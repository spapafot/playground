import type { Readable } from 'node:stream';
import type { ChecksumAlgorithm, PutObjectCommandInput } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { z } from 'zod';
import { aclGrantsSchema } from '../s3-acl.js';
import { tagsSchema, type TagMap } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import {
  encryptionSchema,
  metadataSchema,
  storageClassSchema,
  toEncryptionParams,
  toMetadataParams,
} from '../s3-object-settings.js';
import { setObjectAcl } from './object-acl.js';

// The console's part size. Below it an object is sent in one request, which a precalculated
// checksum needs; 10,000 parts of it make the 160 GB that the Upload page names as the limit.
const PART_SIZE_BYTES = 16 * 1024 * 1024;
const MAX_CHECKSUM_LENGTH = 128;
const ACL_FAILURE_TEXT =
  'The object was uploaded, but its access control list (ACL) was not saved.';

const CHECKSUM_PARAMS = {
  CRC64NVME: 'ChecksumCRC64NVME',
  CRC32: 'ChecksumCRC32',
  CRC32C: 'ChecksumCRC32C',
  SHA1: 'ChecksumSHA1',
  SHA256: 'ChecksumSHA256',
} as const;
type ChecksumFunction = keyof typeof CHECKSUM_PARAMS;

const checksumSchema = z.object({
  algorithm: z.enum(Object.keys(CHECKSUM_PARAMS) as [ChecksumFunction, ...ChecksumFunction[]]),
  /** S3 refuses the upload when it calculates another value. */
  value: z
    .string()
    .max(MAX_CHECKSUM_LENGTH)
    .regex(/^[A-Za-z0-9/+=]+$/, 'A precalculated value is a Base64 encoded string')
    .nullable()
    .default(null),
});

/** Directory buckets take only a storage class of their own. */
const uploadStorageClassSchema = z.union([storageClassSchema, z.literal('EXPRESS_ONEZONE')]);

export const uploadSettingsSchema = z.object({
  storageClass: uploadStorageClassSchema.optional(),
  /** Null uses the default encryption of the bucket. */
  encryption: encryptionSchema.nullable().default(null),
  checksum: checksumSchema.optional(),
  tags: tagsSchema.default({}),
  metadata: metadataSchema.optional(),
  /** Null leaves the object private. */
  grants: aclGrantsSchema.nullable().default(null),
});

export type UploadSettings = z.infer<typeof uploadSettingsSchema>;

/** The settings travel as JSON in the query string, because the body is the file itself. */
export const uploadSettingsQuerySchema = z
  .string()
  .transform((text, context) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      context.addIssue({ code: 'custom', message: 'settings must be JSON' });
      return z.NEVER;
    }
  })
  .pipe(uploadSettingsSchema)
  .optional();

function toTagging(tags: TagMap): string | undefined {
  const pairs = Object.entries(tags).map(
    ([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
  );
  return pairs.length > 0 ? pairs.join('&') : undefined;
}

function toChecksumParams({ algorithm, value }: z.infer<typeof checksumSchema>) {
  const params: Partial<PutObjectCommandInput> = {
    ChecksumAlgorithm: algorithm as ChecksumAlgorithm,
  };
  if (value) params[CHECKSUM_PARAMS[algorithm]] = value;
  return params;
}

function toUploadParams(bucket: string, settings: UploadSettings): Partial<PutObjectCommandInput> {
  return {
    StorageClass: settings.storageClass,
    Tagging: toTagging(settings.tags),
    ...(settings.encryption ? toEncryptionParams(settings.encryption, bucket) : {}),
    ...(settings.checksum ? toChecksumParams(settings.checksum) : {}),
    ...(settings.metadata ? toMetadataParams(settings.metadata) : {}),
  };
}

export interface UploadObjectInput {
  bucket: string;
  key: string;
  body: Readable | Uint8Array;
  /** The type of the file; a Content-Type in the metadata goes first. */
  contentType?: string;
  settings?: UploadSettings;
}

export async function uploadObject(
  context: S3Context,
  { bucket, key, body, contentType, settings }: UploadObjectInput,
): Promise<void> {
  // Upload switches to multipart for large bodies, so files are never buffered whole
  const upload = new Upload({
    client: context.s3(),
    partSize: PART_SIZE_BYTES,
    params: {
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      ...(settings ? toUploadParams(bucket, settings) : {}),
    },
  });
  const { VersionId: versionId } = await upload.done();
  // Not sent with the object: the emulator drops the ACL of a multipart upload
  if (settings?.grants) {
    try {
      await setObjectAcl(context, { bucket, key, versionId }, settings.grants);
    } catch (error) {
      if (error instanceof Error) error.message = `${ACL_FAILURE_TEXT} ${error.message}`;
      throw error;
    }
  }
}
