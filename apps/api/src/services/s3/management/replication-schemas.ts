import { z } from 'zod';
import { objectFilterSchema } from '../s3-object-filter.js';
import { storageClassSchema } from '../s3-object-settings.js';
import { ruleNameSchema } from './lifecycle-schemas.js';

const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;

const replicationRuleFields = z.object({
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
});

export const replicationRuleSchema = replicationRuleFields.refine(
  (rule) => !rule.replicationTimeControl || rule.metrics,
  {
    message: 'Replication Time Control includes replication metrics',
    path: ['metrics'],
  },
);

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

/** The page as it was opened, in the shape of the GET answer, so nothing here is refused. */
const loadedReplicationSchema = z.object({
  roleArn: z.string(),
  /** Null when the rule was deleted since; left out for a new rule. */
  rule: replicationRuleFields.extend({ storageClass: z.string().nullable() }).nullable().optional(),
});

export type LoadedReplication = z.infer<typeof loadedReplicationSchema>;

export const saveReplicationRuleSchema = z.object({
  rule: replicationRuleSchema,
  role: replicationRoleSchema,
  loaded: loadedReplicationSchema.optional(),
});

export type SaveReplicationRuleInput = z.infer<typeof saveReplicationRuleSchema>;
