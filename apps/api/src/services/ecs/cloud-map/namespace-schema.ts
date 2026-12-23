import { z } from 'zod';

const MAX_NAMESPACE_LENGTH = 1024;

/** The name or the ARN of a Cloud Map namespace. */
export const namespaceSchema = z
  .string()
  .trim()
  .min(1, 'Enter a namespace')
  .max(MAX_NAMESPACE_LENGTH)
  .regex(/^[!-~]+$/, 'A namespace name has no spaces and only ASCII characters');
