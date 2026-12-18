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
}

export type TtlStatus = 'ENABLING' | 'DISABLING' | 'ENABLED' | 'DISABLED';

export type EncryptionType = 'AWS_OWNED' | 'AWS_MANAGED' | 'CUSTOMER_MANAGED';

export interface TableDetail extends TableSummary {
  indexes: TableIndex[];
  ttl: { status: TtlStatus; attributeName: string | null };
  /** AWS_OWNED is the default "AWS-owned key"; the KMS key types carry the key ARN. */
  encryption: { type: EncryptionType; kmsKeyArn: string | null };
  stream: { enabled: boolean; viewType: string | null; arn: string | null };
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
}

/** PATCH /tables/:name. Send only what changes; capacity is required for PROVISIONED. */
export interface UpdateTableInput {
  billingMode?: BillingMode;
  readCapacity?: number;
  writeCapacity?: number;
  deletionProtection?: boolean;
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

export type PutItemMode = 'create' | 'replace';
