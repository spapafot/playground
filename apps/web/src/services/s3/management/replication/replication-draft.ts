import { serviceRoleError, type ServiceRoleChoice } from '../../../../components/service-role';
import {
  getObjectFilterError,
  MATCH_ALL_OBJECTS,
  type ObjectFilterDraft,
  toObjectFilter,
  toObjectFilterDraft,
} from '../../filters/object-filter';
import { buildS3Uri } from '../../s3-format';
import { parseS3Uri } from '../../s3-uri';
import { DEFAULT_STORAGE_CLASS } from '../../storage-class/storage-classes';
import type {
  ReplicationConfiguration,
  ReplicationRoleInput,
  ReplicationRule,
  SaveReplicationRuleInput,
} from '../management-types';

const MAX_NAME_LENGTH = 255;
const WHOLE_NUMBER = /^\d+$/;

export interface ReplicationDraft {
  name: string;
  enabled: boolean;
  priority: string;
  filter: ObjectFilterDraft;
  /** An S3 URI; replication goes to a whole bucket, so without a prefix. */
  destination: string;
  role: ServiceRoleChoice;
  replicatesKmsObjects: boolean;
  replicaKmsKeyId: string;
  changesStorageClass: boolean;
  storageClass: string;
  replicationTimeControl: boolean;
  metrics: boolean;
  deleteMarkers: boolean;
  replicaModifications: boolean;
}

/** Two rules can't share a priority, so a new one goes above the others, as in the console. */
function getNextPriority(rules: ReplicationRule[]): number {
  return rules.length === 0 ? 0 : Math.max(...rules.map(({ priority }) => priority)) + 1;
}

export function toReplicationDraft(
  rule: ReplicationRule | undefined,
  { roleArn, rules }: ReplicationConfiguration,
  defaultRoleName: string,
): ReplicationDraft {
  return {
    name: rule?.name ?? '',
    enabled: rule?.enabled ?? true,
    priority: String(rule?.priority ?? getNextPriority(rules)),
    filter: rule ? toObjectFilterDraft(rule.filter) : { ...MATCH_ALL_OBJECTS, appliesToAll: false },
    destination: rule ? buildS3Uri(rule.destinationBucket) : '',
    role: roleArn ? { mode: 'existing', roleArn } : { mode: 'new', roleName: defaultRoleName },
    replicatesKmsObjects: Boolean(rule?.replicaKmsKeyId),
    replicaKmsKeyId: rule?.replicaKmsKeyId ?? '',
    changesStorageClass: Boolean(rule?.storageClass),
    storageClass: rule?.storageClass ?? DEFAULT_STORAGE_CLASS,
    replicationTimeControl: rule?.replicationTimeControl ?? false,
    metrics: rule?.metrics ?? false,
    deleteMarkers: rule?.deleteMarkers ?? false,
    replicaModifications: rule?.replicaModifications ?? false,
  };
}

/** The bucket the rule replicates to, or null while the URI doesn't name one. */
export function getDestinationBucket(draft: ReplicationDraft): string | null {
  const location = parseS3Uri(draft.destination);
  return location && !location.prefix ? location.bucket : null;
}

/** S3 refuses delete marker replication on rules that filter by tag. */
export function canReplicateDeleteMarkers({ filter }: ReplicationDraft): boolean {
  return filter.appliesToAll || filter.tags.length === 0;
}

export interface ReplicationErrors {
  name?: string;
  priority?: string;
  filter?: string;
  destination?: string;
  role?: string;
  replicaKmsKeyId?: string;
}

function getNameError(name: string, takenNames: string[]): string | undefined {
  if (!name) return 'Enter a rule name.';
  if (name.length > MAX_NAME_LENGTH) return `Use up to ${MAX_NAME_LENGTH} characters.`;
  return takenNames.includes(name) ? `A rule named "${name}" already exists.` : undefined;
}

function getPriorityError(priority: string, otherRules: ReplicationRule[]): string | undefined {
  if (!WHOLE_NUMBER.test(priority.trim())) return 'Enter a whole number, 0 or more.';
  const isTaken = otherRules.some((rule) => rule.priority === Number(priority));
  return isTaken ? 'Another rule has this priority.' : undefined;
}

export function getReplicationErrors(
  draft: ReplicationDraft,
  bucketName: string,
  otherRules: ReplicationRule[],
): ReplicationErrors {
  const destinationBucket = getDestinationBucket(draft);
  let destinationError: string | undefined;
  if (!destinationBucket) destinationError = 'Enter a bucket such as s3://my-replicas.';
  else if (destinationBucket === bucketName) {
    destinationError = 'Choose a bucket other than the source bucket.';
  }
  return {
    name: getNameError(
      draft.name.trim(),
      otherRules.map(({ name }) => name),
    ),
    priority: getPriorityError(draft.priority, otherRules),
    filter: getObjectFilterError(draft.filter) ?? undefined,
    destination: destinationError,
    role: serviceRoleError(draft.role) ?? undefined,
    replicaKmsKeyId:
      draft.replicatesKmsObjects && !draft.replicaKmsKeyId.trim()
        ? 'Choose an AWS KMS key.'
        : undefined,
  };
}

export function hasReplicationErrors(errors: ReplicationErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

function toRoleInput(role: ServiceRoleChoice): ReplicationRoleInput {
  return role.mode === 'new' ? role : { mode: 'existing', roleArn: role.roleArn ?? '' };
}

export function toSaveReplicationInput(draft: ReplicationDraft): SaveReplicationRuleInput {
  return {
    role: toRoleInput(draft.role),
    rule: {
      name: draft.name.trim(),
      enabled: draft.enabled,
      priority: Number(draft.priority),
      filter: toObjectFilter(draft.filter),
      destinationBucket: getDestinationBucket(draft) ?? '',
      storageClass: draft.changesStorageClass ? draft.storageClass : null,
      replicaKmsKeyId: draft.replicatesKmsObjects ? draft.replicaKmsKeyId.trim() : null,
      replicationTimeControl: draft.replicationTimeControl,
      metrics: draft.metrics || draft.replicationTimeControl,
      deleteMarkers: draft.deleteMarkers && canReplicateDeleteMarkers(draft),
      replicaModifications: draft.replicaModifications,
    },
  };
}
