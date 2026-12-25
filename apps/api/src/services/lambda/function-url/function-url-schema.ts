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
  cors: functionUrlCorsSchema.nullable().optional(),
});

/** The settings to change; everything that is left out stays, also inside CORS. */
export const functionUrlUpdateSchema = functionUrlSchema.partial().extend({
  /** Null turns CORS off. */
  cors: functionUrlCorsSchema.partial().nullable().optional(),
  /** The CORS lists that the page showed, null while CORS was off. */
  loaded: z
    .object({
      cors: z
        .object({
          allowOrigins: z.array(z.string()),
          allowMethods: z.array(z.string()),
          allowHeaders: z.array(z.string()),
          exposeHeaders: z.array(z.string()),
        })
        .nullable(),
    })
    .optional(),
});
