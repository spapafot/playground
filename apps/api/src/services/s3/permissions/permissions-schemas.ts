import { ObjectOwnership } from '@aws-sdk/client-s3';
import { z } from 'zod';
import { aclGrantsSchema, loadedAclSchema } from '../s3-acl.js';

export const publicAccessBlockSchema = z.object({
  blockPublicAcls: z.boolean(),
  ignorePublicAcls: z.boolean(),
  blockPublicPolicy: z.boolean(),
  restrictPublicBuckets: z.boolean(),
});

/** Only the settings to change; the others stay as they are. */
export const publicAccessBlockChangesSchema = publicAccessBlockSchema
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, { message: 'Provide a setting to change' });

export const bucketPolicySchema = z.object({
  policy: z.string().min(1),
  /** The policy as the page last read it, null for none. */
  loaded: z.string().nullable().optional(),
});

export const objectOwnershipSchema = z.enum(ObjectOwnership);

export const ownershipBodySchema = z.object({ ownership: objectOwnershipSchema });

export const bucketAclSchema = z.object({
  grants: aclGrantsSchema,
  loaded: loadedAclSchema.optional(),
});

// Strict, so a misspelled member is reported instead of silently dropped
const corsRuleSchema = z.strictObject({
  ID: z.string().optional(),
  AllowedHeaders: z.array(z.string()).optional(),
  AllowedMethods: z.array(z.string()),
  AllowedOrigins: z.array(z.string()),
  ExposeHeaders: z.array(z.string()).optional(),
  MaxAgeSeconds: z.number().int().optional(),
});

export const bucketCorsSchema = z.object({
  rules: z.array(corsRuleSchema),
  /** The rules as the page last read them, as JSON text; null for none. */
  loaded: z.string().nullable().optional(),
});
