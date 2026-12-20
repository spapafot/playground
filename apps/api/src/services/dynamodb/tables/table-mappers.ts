import type {
  BillingMode,
  ContinuousBackupsDescription,
  GlobalSecondaryIndexDescription,
  GlobalSecondaryIndexWarmThroughputDescription,
  LocalSecondaryIndexDescription,
  TableDescription,
  TableWarmThroughputDescription,
  TimeToLiveDescription,
  VectorIndexDescription,
} from '@aws-sdk/client-dynamodb';
import { billingModeOf, toTableKeys } from '../dynamodb-common.js';
import type { KeyAttribute } from '../dynamodb-expressions.js';

export type TableClass = 'STANDARD' | 'STANDARD_INFREQUENT_ACCESS';
export type TtlStatus = 'ENABLING' | 'DISABLING' | 'ENABLED' | 'DISABLED';
/** AWS_OWNED is DynamoDB's default key; the other two are KMS keys in the account. */
export type EncryptionType = 'AWS_OWNED' | 'AWS_MANAGED' | 'CUSTOMER_MANAGED';

export interface TableSummary {
  name: string;
  arn: string;
  status: string;
  partitionKey: KeyAttribute;
  sortKey: KeyAttribute | null;
  indexCount: number;
  deletionProtection: boolean;
  billingMode: BillingMode;
  readCapacity: number | null;
  writeCapacity: number | null;
  sizeBytes: number;
  itemCount: number;
  tableClass: TableClass;
  createdAt: string | null;
  tags: Record<string, string>;
}

export interface TableIndex {
  name: string;
  kind: 'GSI' | 'LSI';
  status: string | null;
  partitionKey: KeyAttribute;
  sortKey: KeyAttribute | null;
  projectionType: string;
  nonKeyAttributes: string[];
  readCapacity: number | null;
  writeCapacity: number | null;
  sizeBytes: number;
  itemCount: number;
  /** Global indexes only; local indexes share the table's. */
  warmThroughput: WarmThroughput | null;
}

export interface VectorIndex {
  name: string;
  status: string | null;
  vectorAttribute: string;
  dimensions: number;
  distanceFunction: string;
  projectionType: string;
  nonKeyAttributes: string[];
  sizeBytes: number;
  itemCount: number;
}

export interface PointInTimeRecovery {
  enabled: boolean;
  recoveryPeriodInDays: number | null;
  earliestRestorableTime: string | null;
  latestRestorableTime: string | null;
}

export interface WarmThroughput {
  readUnitsPerSecond: number;
  writeUnitsPerSecond: number;
  status: string | null;
}

export interface TableDetail extends TableSummary {
  tableId: string | null;
  indexes: TableIndex[];
  vectorIndexes: VectorIndex[];
  ttl: { status: TtlStatus; attributeName: string | null };
  encryption: { type: EncryptionType; kmsKeyArn: string | null };
  stream: { enabled: boolean; viewType: string | null; arn: string | null };
  warmThroughput: WarmThroughput | null;
  pointInTimeRecovery: PointInTimeRecovery;
  hasResourcePolicy: boolean;
}

/** What DescribeTable does not say: the key's manager, PITR and whether a policy exists. */
export interface TableDetailExtras {
  timeToLive: TimeToLiveDescription | undefined;
  tags: Record<string, string>;
  encryptionType: EncryptionType;
  continuousBackups: ContinuousBackupsDescription | undefined;
  hasResourcePolicy: boolean;
}

export function toTableSummary(
  description: TableDescription,
  tags: Record<string, string>,
): TableSummary {
  const billingMode = billingModeOf(description);
  const isProvisioned = billingMode === 'PROVISIONED';
  const throughput = description.ProvisionedThroughput;
  return {
    name: description.TableName ?? '',
    arn: description.TableArn ?? '',
    status: description.TableStatus ?? 'ACTIVE',
    ...toTableKeys(description.KeySchema, description.AttributeDefinitions),
    indexCount:
      (description.GlobalSecondaryIndexes?.length ?? 0) +
      (description.LocalSecondaryIndexes?.length ?? 0),
    deletionProtection: description.DeletionProtectionEnabled ?? false,
    billingMode,
    readCapacity: isProvisioned ? (throughput?.ReadCapacityUnits ?? 0) : null,
    writeCapacity: isProvisioned ? (throughput?.WriteCapacityUnits ?? 0) : null,
    sizeBytes: description.TableSizeBytes ?? 0,
    itemCount: description.ItemCount ?? 0,
    tableClass: (description.TableClassSummary?.TableClass as TableClass | undefined) ?? 'STANDARD',
    createdAt: description.CreationDateTime?.toISOString() ?? null,
    tags,
  };
}

function toWarmThroughput(
  warm: TableWarmThroughputDescription | GlobalSecondaryIndexWarmThroughputDescription | undefined,
): WarmThroughput | null {
  return warm
    ? {
        readUnitsPerSecond: warm.ReadUnitsPerSecond ?? 0,
        writeUnitsPerSecond: warm.WriteUnitsPerSecond ?? 0,
        status: warm.Status ?? null,
      }
    : null;
}

function toGlobalIndex(
  index: GlobalSecondaryIndexDescription,
  description: TableDescription,
): TableIndex {
  const isProvisioned = billingModeOf(description) === 'PROVISIONED';
  return {
    name: index.IndexName ?? '',
    kind: 'GSI',
    status: index.IndexStatus ?? null,
    ...toTableKeys(index.KeySchema, description.AttributeDefinitions),
    projectionType: index.Projection?.ProjectionType ?? 'ALL',
    nonKeyAttributes: index.Projection?.NonKeyAttributes ?? [],
    readCapacity: isProvisioned ? (index.ProvisionedThroughput?.ReadCapacityUnits ?? 0) : null,
    writeCapacity: isProvisioned ? (index.ProvisionedThroughput?.WriteCapacityUnits ?? 0) : null,
    sizeBytes: index.IndexSizeBytes ?? 0,
    itemCount: index.ItemCount ?? 0,
    warmThroughput: toWarmThroughput(index.WarmThroughput),
  };
}

function toLocalIndex(
  index: LocalSecondaryIndexDescription,
  description: TableDescription,
): TableIndex {
  return {
    name: index.IndexName ?? '',
    kind: 'LSI',
    status: null,
    ...toTableKeys(index.KeySchema, description.AttributeDefinitions),
    projectionType: index.Projection?.ProjectionType ?? 'ALL',
    nonKeyAttributes: index.Projection?.NonKeyAttributes ?? [],
    readCapacity: null,
    writeCapacity: null,
    sizeBytes: index.IndexSizeBytes ?? 0,
    itemCount: index.ItemCount ?? 0,
    warmThroughput: null,
  };
}

function toVectorIndex(index: VectorIndexDescription): VectorIndex {
  return {
    name: index.IndexName ?? '',
    status: index.IndexStatus ?? null,
    vectorAttribute: index.VectorAttribute?.AttributeName ?? '',
    dimensions: index.Dimensions ?? 0,
    distanceFunction: index.DistanceFunction ?? 'COSINE',
    projectionType: index.Projection?.ProjectionType ?? 'ALL',
    nonKeyAttributes: index.Projection?.NonKeyAttributes ?? [],
    sizeBytes: index.IndexSizeBytes ?? 0,
    itemCount: index.ItemCount ?? 0,
  };
}

function toPointInTimeRecovery(
  continuousBackups: ContinuousBackupsDescription | undefined,
): PointInTimeRecovery {
  const description = continuousBackups?.PointInTimeRecoveryDescription;
  const enabled = description?.PointInTimeRecoveryStatus === 'ENABLED';
  return {
    enabled,
    recoveryPeriodInDays: enabled ? (description.RecoveryPeriodInDays ?? null) : null,
    earliestRestorableTime: description?.EarliestRestorableDateTime?.toISOString() ?? null,
    latestRestorableTime: description?.LatestRestorableDateTime?.toISOString() ?? null,
  };
}

/** True when DynamoDB encrypts the table with a KMS key rather than its own AWS owned key. */
export function usesKmsKey(description: TableDescription): boolean {
  const sse = description.SSEDescription;
  return sse?.SSEType === 'KMS' && sse.Status !== 'DISABLED' && sse.Status !== 'DISABLING';
}

export function toTableDetail(
  description: TableDescription,
  extras: TableDetailExtras,
): TableDetail {
  const { timeToLive } = extras;
  return {
    ...toTableSummary(description, extras.tags),
    tableId: description.TableId ?? null,
    indexes: [
      ...(description.GlobalSecondaryIndexes ?? []).map((index) =>
        toGlobalIndex(index, description),
      ),
      ...(description.LocalSecondaryIndexes ?? []).map((index) => toLocalIndex(index, description)),
    ],
    vectorIndexes: (description.VectorIndexes ?? []).map(toVectorIndex),
    ttl: {
      status: (timeToLive?.TimeToLiveStatus as TtlStatus | undefined) ?? 'DISABLED',
      attributeName: timeToLive?.AttributeName ?? null,
    },
    encryption: usesKmsKey(description)
      ? {
          type: extras.encryptionType,
          kmsKeyArn: description.SSEDescription?.KMSMasterKeyArn ?? null,
        }
      : { type: 'AWS_OWNED', kmsKeyArn: null },
    stream: {
      enabled: description.StreamSpecification?.StreamEnabled ?? false,
      viewType: description.StreamSpecification?.StreamViewType ?? null,
      arn: description.LatestStreamArn ?? null,
    },
    warmThroughput: toWarmThroughput(description.WarmThroughput),
    pointInTimeRecovery: toPointInTimeRecovery(extras.continuousBackups),
    hasResourcePolicy: extras.hasResourcePolicy,
  };
}
