import {
  DeleteBucketReplicationCommand,
  GetBucketReplicationCommand,
  PutBucketReplicationCommand,
  type Destination,
  type ReplicationRule as SdkReplicationRule,
  type ReplicationRuleFilter,
  type SourceSelectionCriteria,
} from '@aws-sdk/client-s3';
import { isDeepStrictEqual } from 'node:util';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { fromBucketArn, isAwsError, toBucketArn } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { noSuchItemError, saveNamed } from '../s3-named-items.js';
import { fromSdkFilter, toSdkFilter } from '../s3-object-filter.js';
import { withReplicationRole } from './replication-role.js';
import type {
  LoadedReplication,
  ReplicationRole,
  ReplicationRuleInput,
  SaveReplicationRuleInput,
} from './replication-schemas.js';

const ITEM_LABEL = 'replication rule';
/** The only threshold S3 accepts, for Replication Time Control and for its metrics. */
const THRESHOLD = { Minutes: 15 };
/** A change of one of these turns a rule of the old API version into one of the new version. */
const NEW_VERSION_FIELDS = [
  'filter',
  'priority',
  'deleteMarkers',
  'replicaModifications',
  'replicationTimeControl',
  'metrics',
] as const;

export interface ReplicationRule extends Omit<ReplicationRuleInput, 'storageClass'> {
  storageClass: string | null;
}

export interface ReplicationConfiguration {
  /** Empty while the bucket has no rules. */
  roleArn: string;
  rules: ReplicationRule[];
}

interface StoredConfiguration {
  roleArn: string;
  rules: SdkReplicationRule[];
}

type Status = 'Enabled' | 'Disabled';

function toStatus(enabled: boolean): Status {
  return enabled ? 'Enabled' : 'Disabled';
}

function isEnabled(setting: { Status?: string | undefined } | undefined): boolean {
  return setting?.Status === 'Enabled';
}

function getRuleName(rule: SdkReplicationRule): string {
  return rule.ID ?? '';
}

/** Rules of the old API version have a prefix, no filter, and replicate delete markers unasked. */
function isOldVersion(rule: SdkReplicationRule): boolean {
  return rule.Filter === undefined;
}

function toReplicationRule(rule: SdkReplicationRule): ReplicationRule {
  const destination = rule.Destination;
  const criteria = rule.SourceSelectionCriteria;
  return {
    name: getRuleName(rule),
    enabled: isEnabled(rule),
    priority: rule.Priority ?? 0,
    filter: fromSdkFilter(rule.Filter ?? { Prefix: rule.Prefix }),
    destinationBucket: fromBucketArn(destination?.Bucket),
    storageClass: destination?.StorageClass ?? null,
    replicaKmsKeyId: isEnabled(criteria?.SseKmsEncryptedObjects)
      ? (destination?.EncryptionConfiguration?.ReplicaKmsKeyID ?? null)
      : null,
    replicationTimeControl: isEnabled(destination?.ReplicationTime),
    metrics: isEnabled(destination?.Metrics),
    deleteMarkers: rule.DeleteMarkerReplication
      ? isEnabled(rule.DeleteMarkerReplication)
      : isOldVersion(rule),
    replicaModifications: isEnabled(criteria?.ReplicaModifications),
  };
}

/** Whether the input leaves all of these fields of the stored rule as they are. */
function keeps(
  before: ReplicationRule | undefined,
  input: ReplicationRuleInput,
  ...fields: (keyof ReplicationRuleInput)[]
): boolean {
  return (
    before !== undefined && fields.every((field) => isDeepStrictEqual(before[field], input[field]))
  );
}

function toSdkSourceCriteria(
  input: ReplicationRuleInput,
  stored: SdkReplicationRule | undefined,
  before: ReplicationRule | undefined,
): SourceSelectionCriteria | undefined {
  if (keeps(before, input, 'replicaKmsKeyId', 'replicaModifications')) {
    return stored?.SourceSelectionCriteria;
  }
  const kmsObjects = keeps(before, input, 'replicaKmsKeyId')
    ? stored?.SourceSelectionCriteria?.SseKmsEncryptedObjects
    : { Status: toStatus(input.replicaKmsKeyId !== null) };
  if (!isEnabled(kmsObjects) && !input.replicaModifications) return undefined;
  return {
    SseKmsEncryptedObjects: isEnabled(kmsObjects) ? kmsObjects : undefined,
    ReplicaModifications: { Status: toStatus(input.replicaModifications) },
  };
}

function toSdkDestination(
  input: ReplicationRuleInput,
  stored: SdkReplicationRule | undefined,
  before: ReplicationRule | undefined,
): Destination {
  const destination = stored?.Destination;
  // Replication Time Control needs metrics with a threshold, which stored metrics can lack
  const isTimeControlNew =
    input.replicationTimeControl && !keeps(before, input, 'replicationTimeControl');
  const newMetrics = input.metrics
    ? { Status: toStatus(true), EventThreshold: THRESHOLD }
    : undefined;
  const newTimeControl = input.replicationTimeControl
    ? { Status: toStatus(true), Time: THRESHOLD }
    : undefined;
  const newKey =
    input.replicaKmsKeyId === null ? undefined : { ReplicaKmsKeyID: input.replicaKmsKeyId };
  return {
    // The account of the bucket and the owner of the replicas go with the bucket they were set for
    ...(before?.destinationBucket === input.destinationBucket ? destination : {}),
    Bucket: toBucketArn(input.destinationBucket),
    StorageClass: input.storageClass ?? undefined,
    EncryptionConfiguration: keeps(before, input, 'replicaKmsKeyId')
      ? destination?.EncryptionConfiguration
      : newKey,
    ReplicationTime: keeps(before, input, 'replicationTimeControl')
      ? destination?.ReplicationTime
      : newTimeControl,
    Metrics:
      keeps(before, input, 'metrics') && !isTimeControlNew ? destination?.Metrics : newMetrics,
  };
}

function newFilter({ filter }: ReplicationRuleInput): ReplicationRuleFilter {
  return toSdkFilter(filter) ?? { Prefix: '' };
}

/** What the form can't show of the stored rule stays, such as the replication of old objects. */
function toSdkRule(
  input: ReplicationRuleInput,
  stored: SdkReplicationRule | undefined,
): SdkReplicationRule {
  const before = stored && toReplicationRule(stored);
  const rule = {
    ...stored,
    ID: input.name,
    Status: toStatus(input.enabled),
    SourceSelectionCriteria: toSdkSourceCriteria(input, stored, before),
    Destination: toSdkDestination(input, stored, before),
  };
  if (stored && isOldVersion(stored) && keeps(before, input, ...NEW_VERSION_FIELDS)) return rule;
  return {
    ...rule,
    Priority: input.priority,
    Prefix: undefined,
    Filter: keeps(before, input, 'filter') && stored?.Filter ? stored.Filter : newFilter(input),
    DeleteMarkerReplication: { Status: toStatus(input.deleteMarkers) },
  };
}

async function readConfiguration(context: S3Context, bucket: string): Promise<StoredConfiguration> {
  try {
    const { ReplicationConfiguration: configuration } = await context
      .s3()
      .send(new GetBucketReplicationCommand({ Bucket: bucket }));
    return { roleArn: configuration?.Role ?? '', rules: configuration?.Rules ?? [] };
  } catch (error) {
    if (!isAwsError(error, 'ReplicationConfigurationNotFoundError')) throw error;
    return { roleArn: '', rules: [] };
  }
}

/** The other rules go back exactly as S3 returned them, whatever a form can't show of them. */
async function writeConfiguration(
  context: S3Context,
  bucket: string,
  { roleArn, rules }: StoredConfiguration,
): Promise<void> {
  if (rules.length === 0) {
    await context.s3().send(new DeleteBucketReplicationCommand({ Bucket: bucket }));
    return;
  }
  await context.s3().send(
    new PutBucketReplicationCommand({
      Bucket: bucket,
      ReplicationConfiguration: { Role: roleArn, Rules: rules },
    }),
  );
}

export async function getReplicationConfiguration(
  context: S3Context,
  bucket: string,
): Promise<ReplicationConfiguration> {
  const { roleArn, rules } = await readConfiguration(context, bucket);
  return { roleArn, rules: rules.map(toReplicationRule) };
}

/**
 * The role applies to every rule of the bucket. A form that kept the role it was opened with
 * leaves the current one alone, and one that chose another must not undo a newer choice.
 */
function resolveRole(
  role: ReplicationRole,
  loaded: LoadedReplication | undefined,
  currentRoleArn: string,
): ReplicationRole {
  if (!loaded) return role;
  if (role.mode === 'existing' && role.roleArn === loaded.roleArn) {
    return { mode: 'existing', roleArn: currentRoleArn || role.roleArn };
  }
  assertLoadedState('The IAM role of the replication rules', loaded.roleArn, currentRoleArn);
  return role;
}

/** Adds a rule, or replaces the one named previousName, and sets the role of all rules. */
export async function saveReplicationRule(
  context: S3Context,
  bucket: string,
  { rule, role, loaded }: SaveReplicationRuleInput,
  previousName: string | null,
): Promise<void> {
  const configuration = await readConfiguration(context, bucket);
  const rules = saveNamed({
    items: configuration.rules,
    getName: getRuleName,
    toSaved: (stored) => toSdkRule(rule, stored),
    previousName,
    itemLabel: ITEM_LABEL,
    toState: toReplicationRule,
    loaded: loaded?.rule,
  });
  const newRole = resolveRole(role, loaded, configuration.roleArn);
  await withReplicationRole(context, bucket, rule, newRole, (roleArn) =>
    writeConfiguration(context, bucket, { roleArn, rules }),
  );
}

export async function setReplicationRuleEnabled(
  context: S3Context,
  bucket: string,
  name: string,
  enabled: boolean,
): Promise<void> {
  const configuration = await readConfiguration(context, bucket);
  if (!configuration.rules.some((rule) => getRuleName(rule) === name)) {
    throw noSuchItemError(ITEM_LABEL, name);
  }
  await writeConfiguration(context, bucket, {
    ...configuration,
    rules: configuration.rules.map((rule) =>
      getRuleName(rule) === name ? { ...rule, Status: toStatus(enabled) } : rule,
    ),
  });
}

export async function deleteReplicationRules(
  context: S3Context,
  bucket: string,
  names: string[],
): Promise<void> {
  const configuration = await readConfiguration(context, bucket);
  await writeConfiguration(context, bucket, {
    ...configuration,
    rules: configuration.rules.filter((rule) => !names.includes(getRuleName(rule))),
  });
}
