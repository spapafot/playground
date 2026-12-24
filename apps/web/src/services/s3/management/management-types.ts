import type { ObjectFilter, Section } from '../s3-types';

export interface LifecycleFilter extends ObjectFilter {
  /** Bytes; objects have to be larger than this. */
  minObjectSize: number | null;
  /** Bytes; objects have to be smaller than this. */
  maxObjectSize: number | null;
}

export interface LifecycleTransition {
  days: number;
  storageClass: string;
}

export interface NoncurrentTransition extends LifecycleTransition {
  /** How many newer noncurrent versions stay where they are. */
  newerVersions: number | null;
}

export interface LifecycleRuleInput {
  name: string;
  enabled: boolean;
  filter: LifecycleFilter;
  transitions: LifecycleTransition[];
  expirationDays: number | null;
  deletesExpiredDeleteMarkers: boolean;
  noncurrentTransitions: NoncurrentTransition[];
  noncurrentExpiration: { days: number; newerVersions: number | null } | null;
  abortIncompleteUploadsDays: number | null;
}

export interface LifecycleRule extends LifecycleRuleInput {
  /** The rule acts on a fixed date, which only the AWS CLI and the SDKs can set. */
  usesDates: boolean;
}

export type TransitionMinimumSize = 'all_storage_classes_128K' | 'varies_by_storage_class';

export interface LifecycleConfiguration {
  transitionMinimumSize: TransitionMinimumSize;
  rules: LifecycleRule[];
}

export interface ReplicationRule {
  name: string;
  enabled: boolean;
  priority: number;
  filter: ObjectFilter;
  destinationBucket: string;
  /** Null keeps the storage class of the source object. */
  storageClass: string | null;
  /** Null leaves KMS-encrypted objects out. */
  replicaKmsKeyId: string | null;
  replicationTimeControl: boolean;
  metrics: boolean;
  deleteMarkers: boolean;
  replicaModifications: boolean;
}

export interface ReplicationConfiguration {
  roleArn: string;
  rules: ReplicationRule[];
}

export type ReplicationRoleInput =
  { mode: 'new'; roleName: string } | { mode: 'existing'; roleArn: string };

export interface ReplicationRuleChoice {
  rule: ReplicationRule;
  role: ReplicationRoleInput;
}

/** The role and the edited rule as the page last read them; the rule is null once deleted. */
export interface LoadedReplication {
  roleArn: string;
  /** Left out for a new rule. */
  rule?: ReplicationRule | null;
}

export interface SaveReplicationRuleInput extends ReplicationRuleChoice {
  loaded: LoadedReplication;
}

export type InventoryFormat = 'CSV' | 'ORC' | 'Parquet';
export type InventoryFrequency = 'Daily' | 'Weekly';

export interface InventoryConfiguration {
  name: string;
  enabled: boolean;
  prefix: string;
  includesAllVersions: boolean;
  destinationBucket: string;
  destinationPrefix: string;
  frequency: InventoryFrequency;
  format: InventoryFormat;
  encryption: { type: 'SSE-S3' } | { type: 'SSE-KMS'; kmsKeyArn: string } | null;
  optionalFields: string[];
}

export interface BucketManagement {
  lifecycle: Section<LifecycleConfiguration>;
  replication: Section<ReplicationConfiguration>;
  inventory: Section<InventoryConfiguration[]>;
}
