import {
  DeleteBucketReplicationCommand,
  GetBucketReplicationCommand,
  PutBucketReplicationCommand,
  type ReplicationRule as SdkReplicationRule,
} from '@aws-sdk/client-s3';
import { fromBucketArn, isAwsError, toBucketArn } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { noSuchItemError, saveNamed } from '../s3-named-items.js';
import { fromSdkFilter, toSdkFilter } from '../s3-object-filter.js';
import { withReplicationRole } from './replication-role.js';
import type { ReplicationRole, ReplicationRuleInput } from './replication-schemas.js';

const ITEM_LABEL = 'replication rule';
/** The only threshold S3 accepts, for Replication Time Control and for its metrics. */
const THRESHOLD = { Minutes: 15 };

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
    deleteMarkers: isEnabled(rule.DeleteMarkerReplication),
    replicaModifications: isEnabled(criteria?.ReplicaModifications),
  };
}

function toSdkRule(input: ReplicationRuleInput): SdkReplicationRule {
  const replicatesKms = input.replicaKmsKeyId !== null;
  return {
    ID: input.name,
    Status: toStatus(input.enabled),
    Priority: input.priority,
    Filter: toSdkFilter(input.filter) ?? { Prefix: '' },
    DeleteMarkerReplication: { Status: toStatus(input.deleteMarkers) },
    SourceSelectionCriteria:
      replicatesKms || input.replicaModifications
        ? {
            SseKmsEncryptedObjects: replicatesKms ? { Status: 'Enabled' } : undefined,
            ReplicaModifications: { Status: toStatus(input.replicaModifications) },
          }
        : undefined,
    Destination: {
      Bucket: toBucketArn(input.destinationBucket),
      StorageClass: input.storageClass ?? undefined,
      EncryptionConfiguration:
        input.replicaKmsKeyId === null ? undefined : { ReplicaKmsKeyID: input.replicaKmsKeyId },
      ReplicationTime: input.replicationTimeControl
        ? { Status: 'Enabled', Time: THRESHOLD }
        : undefined,
      Metrics: input.metrics ? { Status: 'Enabled', EventThreshold: THRESHOLD } : undefined,
    },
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

/** Adds a rule, or replaces the one named previousName, and sets the role of all rules. */
export async function saveReplicationRule(
  context: S3Context,
  bucket: string,
  { rule, role }: { rule: ReplicationRuleInput; role: ReplicationRole },
  previousName: string | null,
): Promise<void> {
  const configuration = await readConfiguration(context, bucket);
  const rules = saveNamed({
    items: configuration.rules,
    getName: getRuleName,
    saved: toSdkRule(rule),
    previousName,
    itemLabel: ITEM_LABEL,
  });
  await withReplicationRole(context, bucket, rule, role, (roleArn) =>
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
