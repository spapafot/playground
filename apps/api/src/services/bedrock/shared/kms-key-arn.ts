import { z } from 'zod';

const KMS_KEY_ARN_PATTERN = /^arn:aws(-[^:]+)?:kms:[a-z0-9-]+:[0-9]{12}:key\/[a-zA-Z0-9-]{36}$/;

/** Bedrock also takes an alias for some resources, but reads always answer the ARN of the key. */
export const kmsKeyArnSchema = z
  .string()
  .trim()
  .regex(KMS_KEY_ARN_PATTERN, 'Expected the ARN of a KMS key');
