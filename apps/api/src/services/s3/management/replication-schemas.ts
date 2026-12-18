import { z } from 'zod';
import { objectFilterSchema } from '../s3-object-filter.js';
import { storageClassSchema } from '../s3-object-settings.js';
import { ruleNameSchema } from './lifecycle-schemas.js';

const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;

export const replicationRuleSchema = z
  .object({
    name: ruleNameSchema,
    enabled: z.boolean(),
    priority: z.number().int().nonnegative(),
    filter: objectFilterSchema,
    destinationBucket: z.string().min(1),
    /** Null keeps the storage class of the source object. */
    storageClass: storageClassSchema.nullable(),
    /** The key for the replicas of KMS-encrypted objects; null leaves those objects out. */
    replicaKmsKeyId: z.string().min(1).nullable(),
    replicationTimeControl: z.boolean(),
    metrics: z.boolean(),
    deleteMarkers: z.boolean(),
    replicaModifications: z.boolean(),
  })
  .refine((rule) => !rule.replicationTimeControl || rule.metrics, {
    message: 'Replication Time Control includes replication metrics',
    path: ['metrics'],
  });

export type ReplicationRuleInput = z.infer<typeof replicationRuleSchema>;

/** The role applies to every rule of the bucket. */
const replicationRoleSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('new'),
    roleName: z.string().regex(ROLE_NAME_PATTERN, 'Enter a valid role name'),
  }),
  z.object({ mode: z.literal('existing'), roleArn: z.string().min(1) }),
]);

export type ReplicationRole = z.infer<typeof replicationRoleSchema>;

export const saveReplicationRuleSchema = z.object({
  rule: replicationRuleSchema,
  role: replicationRoleSchema,
});
