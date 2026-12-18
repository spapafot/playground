import { z } from 'zod';

const BYTES_PER_MEBIBYTE = 1024 * 1024;
/** Lambda's limit for a package that is uploaded with the request. */
const MAX_UPLOAD_BYTES = 50 * BYTES_PER_MEBIBYTE;
const BASE64_CHARACTERS_PER_BYTE = 4 / 3;
const MAX_BASE64_LENGTH = Math.ceil(MAX_UPLOAD_BYTES * BASE64_CHARACTERS_PER_BYTE) + 4;
const MAX_KEY_LENGTH = 1024;

/** A .zip file sent with the request (base64) or read by Lambda from Amazon S3. */
export const packageSourceSchema = z.union([
  z.object({
    zipFile: z.string().min(1).max(MAX_BASE64_LENGTH, 'Upload files above 50 MB through S3'),
  }),
  z.object({
    s3Bucket: z.string().min(1),
    s3Key: z.string().min(1).max(MAX_KEY_LENGTH),
    s3ObjectVersion: z.string().min(1).optional(),
  }),
]);

export type PackageSource = z.infer<typeof packageSourceSchema>;

export interface PackageParameters {
  ZipFile?: Uint8Array;
  S3Bucket?: string;
  S3Key?: string;
  S3ObjectVersion?: string;
}

/** The fields CreateFunction, UpdateFunctionCode and PublishLayerVersion share. */
export function toPackageParameters(source: PackageSource): PackageParameters {
  if ('zipFile' in source) return { ZipFile: Buffer.from(source.zipFile, 'base64') };
  return {
    S3Bucket: source.s3Bucket,
    S3Key: source.s3Key,
    S3ObjectVersion: source.s3ObjectVersion,
  };
}
