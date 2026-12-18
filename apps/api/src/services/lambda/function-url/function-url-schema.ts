import { z } from 'zod';

/** The methods a function URL's CORS settings take; "*" allows them all. */
export const CORS_METHODS = [
  '*',
  'GET',
  'POST',
  'PUT',
  'DELETE',
  'PATCH',
  'HEAD',
  'OPTIONS',
] as const;
const MAX_CORS_VALUES = 100;
const MAX_CORS_VALUE_LENGTH = 1024;
const MAX_AGE_SECONDS = 86_400;

const corsValuesSchema = z
  .array(z.string().trim().min(1).max(MAX_CORS_VALUE_LENGTH))
  .max(MAX_CORS_VALUES);

export const functionUrlCorsSchema = z.object({
  allowOrigins: corsValuesSchema,
  allowMethods: z.array(z.enum(CORS_METHODS)).max(CORS_METHODS.length),
  allowHeaders: corsValuesSchema,
  exposeHeaders: corsValuesSchema,
  maxAge: z.number().int().min(0).max(MAX_AGE_SECONDS).nullable(),
  allowCredentials: z.boolean(),
});

export const functionUrlSchema = z.object({
  authType: z.enum(['NONE', 'AWS_IAM']),
  invokeMode: z.enum(['BUFFERED', 'RESPONSE_STREAM']).optional(),
  /** Null turns CORS off; left out, an existing URL keeps its settings. */
  cors: functionUrlCorsSchema.nullable().optional(),
});
