import { ObjectOwnership } from '@aws-sdk/client-s3';
import { z } from 'zod';
import { aclGrantsSchema } from '../s3-acl.js';

export const publicAccessBlockSchema = z.object({
  blockPublicAcls: z.boolean(),
  ignorePublicAcls: z.boolean(),
  blockPublicPolicy: z.boolean(),
  restrictPublicBuckets: z.boolean(),
});

export const bucketPolicySchema = z.object({ policy: z.string().min(1) });

export const objectOwnershipSchema = z.enum(ObjectOwnership);

export const ownershipBodySchema = z.object({ ownership: objectOwnershipSchema });

export const bucketAclSchema = z.object({ grants: aclGrantsSchema });

// Strict, so a misspelled member is reported instead of silently dropped
const corsRuleSchema = z.strictObject({
  ID: z.string().optional(),
  AllowedHeaders: z.array(z.string()).optional(),
  AllowedMethods: z.array(z.string()),
  AllowedOrigins: z.array(z.string()),
  ExposeHeaders: z.array(z.string()).optional(),
  MaxAgeSeconds: z.number().int().optional(),
});

export const bucketCorsSchema = z.object({ rules: z.array(corsRuleSchema) });
