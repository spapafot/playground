/**
 * DynamoDB JSON as the Playground API sends it: binary values (B, BS) are base64 strings and
 * numbers stay strings, so no precision is lost.
 */
export type AttributeValue =
  | { S: string }
  | { N: string }
  | { B: string }
  | { BOOL: boolean }
  | { NULL: true }
  | { SS: string[] }
  | { NS: string[] }
  | { BS: string[] }
  | { L: AttributeValue[] }
  | { M: Record<string, AttributeValue> };

export type AttributeType = 'S' | 'N' | 'B' | 'BOOL' | 'NULL' | 'SS' | 'NS' | 'BS' | 'L' | 'M';

export type Item = Record<string, AttributeValue>;

export type KeyType = 'S' | 'N' | 'B';

export interface KeyAttribute {
  name: string;
  type: KeyType;
}

/** DynamoDB table statuses; the emulator reports CREATING, UPDATING, DELETING and ACTIVE. */
export type TableStatus =
  | 'CREATING'
  | 'UPDATING'
  | 'DELETING'
  | 'ACTIVE'
  | 'INACCESSIBLE_ENCRYPTION_CREDENTIALS'
  | 'ARCHIVING'
  | 'ARCHIVED';

export type BillingMode = 'PAY_PER_REQUEST' | 'PROVISIONED';

export type TableClass = 'STANDARD' | 'STANDARD_INFREQUENT_ACCESS';

export interface TableSummary {
  name: string;
  arn: string;
  status: TableStatus;
  partitionKey: KeyAttribute;
  sortKey: KeyAttribute | null;
  indexCount: number;
  deletionProtection: boolean;
  billingMode: BillingMode;
  /** Provisioned capacity units; null for on-demand tables. */
  readCapacity: number | null;
  writeCapacity: number | null;
  /** As DynamoDB reports it; the emulator, like AWS, does not update it on every write. */
  sizeBytes: number;
  itemCount: number;
  tableClass: TableClass;
  createdAt: string | null;
  tags: Record<string, string>;
}

export type IndexKind = 'GSI' | 'LSI';

export type ProjectionType = 'ALL' | 'KEYS_ONLY' | 'INCLUDE';

export interface TableIndex {
  name: string;
  kind: IndexKind;
  /** GSIs only; local indexes have no status of their own. */
  status: string | null;
  partitionKey: KeyAttribute;
  sortKey: KeyAttribute | null;
  projectionType: ProjectionType;
  /** Attribute names projected by an INCLUDE projection. */
  nonKeyAttributes: string[];
  /** Provisioned GSIs only. */
  readCapacity: number | null;
  writeCapacity: number | null;
  sizeBytes: number;
  itemCount: number;
  /** GSIs only; local indexes share the table's. */
  warmThroughput: WarmThroughput | null;
}

export type TtlStatus = 'ENABLING' | 'DISABLING' | 'ENABLED' | 'DISABLED';

export type EncryptionType = 'AWS_OWNED' | 'AWS_MANAGED' | 'CUSTOMER_MANAGED';

export type DistanceFunction = 'COSINE' | 'EUCLIDEAN' | 'DOT_PRODUCT';

export interface VectorIndex {
  name: string;
  status: string | null;
  vectorAttribute: string;
  dimensions: number;
  distanceFunction: DistanceFunction;
  projectionType: ProjectionType;
  nonKeyAttributes: string[];
  sizeBytes: number;
  itemCount: number;
}

export interface WarmThroughput {
  readUnitsPerSecond: number;
  writeUnitsPerSecond: number;
  /** UPDATING while a change is applied, then ACTIVE. */
  status: string | null;
}

export interface PointInTimeRecovery {
  enabled: boolean;
  recoveryPeriodInDays: number | null;
  earliestRestorableTime: string | null;
  latestRestorableTime: string | null;
}

export type StreamViewType = 'KEYS_ONLY' | 'NEW_IMAGE' | 'OLD_IMAGE' | 'NEW_AND_OLD_IMAGES';

export interface TableDetail extends TableSummary {
  tableId: string | null;
  indexes: TableIndex[];
  vectorIndexes: VectorIndex[];
  ttl: { status: TtlStatus; attributeName: string | null };
  /** AWS_OWNED is the default "AWS-owned key"; the KMS key types carry the key ARN. */
  encryption: { type: EncryptionType; kmsKeyArn: string | null };
  stream: { enabled: boolean; viewType: StreamViewType | null; arn: string | null };
  warmThroughput: WarmThroughput | null;
  pointInTimeRecovery: PointInTimeRecovery;
  hasResourcePolicy: boolean;
}

export interface EncryptionInput {
  type: EncryptionType;
  /** Customer managed keys only: the key ARN, ID or alias. */
  kmsKeyId?: string;
}

export interface IndexProjectionInput {
  projectionType: ProjectionType;
  nonKeyAttributes: string[];
}

export interface GlobalIndexInput extends IndexProjectionInput {
  name: string;
  partitionKey: KeyAttribute;
  sortKey?: KeyAttribute;
  /** Provisioned tables only; the table's capacity when left out. */
  readCapacity?: number;
  writeCapacity?: number;
}

export interface LocalIndexInput extends IndexProjectionInput {
  name: string;
  sortKey: KeyAttribute;
}

export interface VectorIndexInput extends IndexProjectionInput {
  name: string;
  vectorAttribute: string;
  dimensions: number;
  distanceFunction: DistanceFunction;
}

export interface WarmThroughputInput {
  readUnitsPerSecond: number;
  writeUnitsPerSecond: number;
}

export interface IndexWarmThroughputInput extends WarmThroughputInput {
  indexName: string;
}

export interface CreateTableInput {
  name: string;
  partitionKey: KeyAttribute;
  sortKey?: KeyAttribute;
  billingMode: BillingMode;
  /** Required when billingMode is PROVISIONED. */
  readCapacity?: number;
  writeCapacity?: number;
  tableClass: TableClass;
  deletionProtection: boolean;
  tags: Record<string, string>;
  globalIndexes: GlobalIndexInput[];
  localIndexes: LocalIndexInput[];
  encryption: EncryptionInput;
  warmThroughput?: WarmThroughputInput;
  resourcePolicy?: string;
}

/** PATCH /tables/:name. Send only what changes; capacity is required for PROVISIONED. */
export interface UpdateTableInput {
  billingMode?: BillingMode;
  readCapacity?: number;
  writeCapacity?: number;
  deletionProtection?: boolean;
  tableClass?: TableClass;
  encryption?: EncryptionInput;
  warmThroughput?: WarmThroughputInput;
  indexWarmThroughput?: IndexWarmThroughputInput[];
  stream?: { enabled: boolean; viewType?: StreamViewType };
}

export interface SetTagsInput {
  tags: Record<string, string>;
  /** The tags that the form was opened with. */
  loaded: Record<string, string>;
}

export interface UpdateTtlInput {
  enabled: boolean;
  attributeName: string;
}

export type FilterCondition =
  | 'EQ'
  | 'NE'
  | 'LT'
  | 'LE'
  | 'GT'
  | 'GE'
  | 'BETWEEN'
  | 'EXISTS'
  | 'NOT_EXISTS'
  | 'CONTAINS'
  | 'NOT_CONTAINS'
  | 'BEGINS_WITH';

export type SortKeyCondition = 'EQ' | 'LT' | 'LE' | 'GT' | 'GE' | 'BETWEEN' | 'BEGINS_WITH';

/** Scalar types a filter value can have. */
export type FilterValueType = 'S' | 'N' | 'B' | 'BOOL' | 'NULL';

export interface ItemFilter {
  attributeName: string;
  condition: FilterCondition;
  type: FilterValueType;
  /** Omitted for EXISTS, NOT_EXISTS and NULL; "true" or "false" for BOOL; base64 for B. */
  value?: string;
  /** The upper bound of BETWEEN. */
  value2?: string;
}

export interface ScanInput {
  indexName?: string;
  /** Attribute names to return; omit for all attributes. */
  projection?: string[];
  filters: ItemFilter[];
  limit: number;
  nextToken?: string;
}

export interface QueryInput extends ScanInput {
  /** Typed with the partition key of the table or index. */
  partitionKeyValue: string;
  sortKey?: { condition: SortKeyCondition; value: string; value2?: string };
  /** false sorts descending. */
  scanIndexForward?: boolean;
}

export interface ItemPage {
  items: Item[];
  /** Present while DynamoDB returned a LastEvaluatedKey. */
  nextToken: string | null;
  count: number;
  scannedCount: number;
}

export type PutItemInput =
  | { mode: 'create'; item: Item }
  /** Saves the difference between the item that the save was built from and the edited one. */
  | { mode: 'replace'; item: Item; loaded: Item };

export interface VectorSearchInput {
  indexName: string;
  vector: number[];
  topK: number;
}

export interface VectorSearchResult {
  item: Item;
  /** Lower is closer for COSINE and EUCLIDEAN, higher is closer for DOT_PRODUCT. */
  score: number | null;
}

export interface ResourcePolicy {
  policy: string | null;
  revisionId: string | null;
}

export interface PutPolicyInput {
  policy: string;
  /** The policy that the save was built from. */
  loaded: ResourcePolicy;
}

export type CreationTimePrecision = 'MILLISECOND' | 'MICROSECOND';

export interface KinesisDestination {
  streamArn: string;
  status: string;
  statusDescription: string | null;
  precision: CreationTimePrecision | null;
}

export type BackupType = 'USER' | 'SYSTEM' | 'AWS_BACKUP';

export interface Backup {
  arn: string;
  name: string;
  status: string;
  type: BackupType;
  tableName: string;
  tableArn: string | null;
  sizeBytes: number | null;
  createdAt: string | null;
  expiresAt: string | null;
}

export interface BackupDetail extends Backup {
  itemCount: number | null;
  billingMode: string | null;
  partitionKey: string | null;
  sortKey: string | null;
  globalIndexNames: string[];
  localIndexNames: string[];
}

export interface RestoreOptions {
  targetTableName: string;
  includeIndexes: boolean;
  encryption: EncryptionInput;
  billingMode?: BillingMode;
  readCapacity?: number;
  writeCapacity?: number;
}

export interface PointInTimeRestoreInput extends RestoreOptions {
  /** ISO time; omit for the latest restorable time. */
  restoreDateTime?: string;
}

export type ExportFormat = 'DYNAMODB_JSON' | 'ION';
export type ExportType = 'FULL_EXPORT' | 'INCREMENTAL_EXPORT';
export type ExportViewType = 'NEW_IMAGE' | 'NEW_AND_OLD_IMAGES';

export interface TableExport {
  arn: string;
  status: string;
  tableName: string;
  tableArn: string | null;
  s3Bucket: string | null;
  s3Prefix: string | null;
  format: string | null;
  type: string | null;
  exportTime: string | null;
  startTime: string | null;
  endTime: string | null;
  itemCount: number | null;
  billedSizeBytes: number | null;
  manifest: string | null;
  sseAlgorithm: string | null;
  kmsKeyId: string | null;
  failureMessage: string | null;
  incremental: { fromTime: string | null; toTime: string | null; viewType: string | null } | null;
}

export interface ExportInput {
  tableName: string;
  s3Bucket: string;
  s3Prefix?: string;
  s3BucketOwner?: string;
  format: ExportFormat;
  type: ExportType;
  exportTime?: string;
  incremental?: { fromTime: string; toTime: string; viewType: ExportViewType };
  sseAlgorithm: 'AES256' | 'KMS';
  kmsKeyId?: string;
}

export type ImportFormat = 'CSV' | 'DYNAMODB_JSON' | 'ION';
export type CompressionType = 'NONE' | 'GZIP' | 'ZSTD';

export interface TableImport {
  arn: string;
  status: string;
  tableName: string;
  tableArn: string | null;
  s3Bucket: string | null;
  s3KeyPrefix: string | null;
  format: string | null;
  compression: string | null;
  startTime: string | null;
  endTime: string | null;
  processedItemCount: number | null;
  importedItemCount: number | null;
  processedSizeBytes: number | null;
  errorCount: number | null;
  failureMessage: string | null;
}

export interface ImportInput {
  s3Bucket: string;
  s3KeyPrefix?: string;
  s3BucketOwner?: string;
  format: ImportFormat;
  compression: CompressionType;
  csvDelimiter?: string;
  csvHeaders?: string[];
  table: {
    name: string;
    partitionKey: KeyAttribute;
    sortKey?: KeyAttribute;
    billingMode: BillingMode;
    readCapacity?: number;
    writeCapacity?: number;
    globalIndexes: GlobalIndexInput[];
    encryption: EncryptionInput;
  };
}

export type BulkOutputType = 'ERROR' | 'CONDITION_CHECK_FAILURE';

export interface BulkOperation {
  arn: string;
  status: string;
  tableName: string;
  inputBucket: string | null;
  inputPrefix: string | null;
  inputFormat: string | null;
  outputBucket: string | null;
  outputPrefix: string | null;
  outputTypes: string[];
  startTime: string | null;
  endTime: string | null;
  processedItemCount: number | null;
  failedItemCount: number | null;
  processedInputBytes: number | null;
  totalInputBytes: number | null;
  performanceTier: string | null;
  maxWriteRequestUnits: number | null;
  failureMessage: string | null;
}

export interface BulkPutInput {
  tableName: string;
  inputBucket: string;
  inputPrefix?: string;
  inputFormat: 'DYNAMODB_JSON';
  compression: CompressionType;
  outputBucket: string;
  outputPrefix?: string;
  outputTypes: BulkOutputType[];
  maxWriteRequestUnits?: number;
  performanceTier: 'STANDARD' | 'ACCELERATED';
}

export interface StatementInput {
  statement: string;
  parameters: AttributeValue[];
  nextToken?: string;
  limit?: number;
}

export interface StatementResult {
  items: Item[];
  nextToken: string | null;
}
