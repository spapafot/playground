import { z } from 'zod';

const MIN_BUCKET_NAME_LENGTH = 3;
const MAX_BUCKET_NAME_LENGTH = 63;
const MAX_PREFIX_LENGTH = 1024;

/** S3's bucket naming rule: lowercase letters, numbers, dots and hyphens. */
export const s3BucketNameSchema = z
  .string()
  .min(MIN_BUCKET_NAME_LENGTH)
  .max(MAX_BUCKET_NAME_LENGTH)
  .regex(/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/, 'Enter a valid S3 bucket name');

export const s3PrefixSchema = z.string().max(MAX_PREFIX_LENGTH);

export const accountIdSchema = z.string().regex(/^\d{12}$/, 'Enter a 12-digit account ID');
