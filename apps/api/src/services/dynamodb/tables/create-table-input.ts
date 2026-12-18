import type {
  AttributeDefinition,
  BillingMode,
  CreateTableCommandInput,
  GlobalSecondaryIndex,
  KeySchemaElement,
  LocalSecondaryIndex,
  Projection,
  ProvisionedThroughput,
  SSESpecification,
} from '@aws-sdk/client-dynamodb';
import { invalidInput } from '../dynamodb-errors.js';
import type { KeyAttribute } from '../dynamodb-expressions.js';
import type { TableClass } from './table-mappers.js';
import type { EncryptionInput, WarmThroughputInput } from './table-updates.js';

export type ProjectionType = 'ALL' | 'KEYS_ONLY' | 'INCLUDE';

export interface IndexProjectionInput {
  projectionType: ProjectionType;
  /** The attributes an INCLUDE projection copies; ignored for the other types. */
  nonKeyAttributes: string[];
}

export interface GlobalIndexInput extends IndexProjectionInput {
  name: string;
  partitionKey: KeyAttribute;
  sortKey?: KeyAttribute;
  /** Provisioned tables only; the table's own capacity when omitted. */
  readCapacity?: number;
  writeCapacity?: number;
}

/** A local index shares the table's partition key and adds its own sort key. */
export interface LocalIndexInput extends IndexProjectionInput {
  name: string;
  sortKey: KeyAttribute;
}

export interface CreateTableInput {
  name: string;
  partitionKey: KeyAttribute;
  sortKey?: KeyAttribute;
  billingMode: BillingMode;
  readCapacity?: number;
  writeCapacity?: number;
  tableClass: TableClass;
  deletionProtection: boolean;
  tags: Record<string, string>;
  globalIndexes: GlobalIndexInput[];
  localIndexes: LocalIndexInput[];
  encryption: EncryptionInput;
  warmThroughput?: WarmThroughputInput;
  /** A resource-based policy document as JSON text. */
  resourcePolicy?: string;
}

export function toKeySchema(
  partitionKey: KeyAttribute,
  sortKey?: KeyAttribute,
): KeySchemaElement[] {
  return [
    { AttributeName: partitionKey.name, KeyType: 'HASH' },
    ...(sortKey ? [{ AttributeName: sortKey.name, KeyType: 'RANGE' as const }] : []),
  ];
}

export function toProjection(input: IndexProjectionInput): Projection {
  return input.projectionType === 'INCLUDE'
    ? { ProjectionType: 'INCLUDE', NonKeyAttributes: input.nonKeyAttributes }
    : { ProjectionType: input.projectionType };
}

/**
 * One definition per key attribute of the table and its indexes. DynamoDB refuses an attribute
 * defined twice, so a name used with two types is refused here with a readable message.
 */
export function toAttributeDefinitions(keys: KeyAttribute[]): AttributeDefinition[] {
  const types = new Map<string, KeyAttribute['type']>();
  for (const key of keys) {
    const knownType = types.get(key.name);
    if (knownType && knownType !== key.type) {
      throw invalidInput(
        `The attribute ${key.name} is used as a key with two types. Give it one type everywhere.`,
      );
    }
    types.set(key.name, key.type);
  }
  return [...types].map(([name, type]) => ({ AttributeName: name, AttributeType: type }));
}

export function toSseSpecification(encryption: EncryptionInput): SSESpecification | undefined {
  if (encryption.type === 'AWS_OWNED') return undefined;
  if (encryption.type === 'AWS_MANAGED') return { Enabled: true, SSEType: 'KMS' };
  if (!encryption.kmsKeyId) throw invalidInput('Choose an AWS KMS key.');
  return { Enabled: true, SSEType: 'KMS', KMSMasterKeyId: encryption.kmsKeyId };
}

function toGlobalIndex(
  index: GlobalIndexInput,
  tableThroughput: ProvisionedThroughput | undefined,
): GlobalSecondaryIndex {
  const throughput =
    tableThroughput && index.readCapacity !== undefined && index.writeCapacity !== undefined
      ? { ReadCapacityUnits: index.readCapacity, WriteCapacityUnits: index.writeCapacity }
      : tableThroughput;
  return {
    IndexName: index.name,
    KeySchema: toKeySchema(index.partitionKey, index.sortKey),
    Projection: toProjection(index),
    ProvisionedThroughput: throughput,
  };
}

function toLocalIndex(index: LocalIndexInput, partitionKey: KeyAttribute): LocalSecondaryIndex {
  return {
    IndexName: index.name,
    KeySchema: toKeySchema(partitionKey, index.sortKey),
    Projection: toProjection(index),
  };
}

export function buildCreateTableCommandInput(input: CreateTableInput): CreateTableCommandInput {
  if (input.localIndexes.length > 0 && !input.sortKey) {
    throw invalidInput('Local secondary indexes need a table with a sort key.');
  }
  const tableThroughput =
    input.billingMode === 'PROVISIONED'
      ? { ReadCapacityUnits: input.readCapacity, WriteCapacityUnits: input.writeCapacity }
      : undefined;
  const keys = [
    input.partitionKey,
    ...(input.sortKey ? [input.sortKey] : []),
    ...input.globalIndexes.flatMap((index) => [
      index.partitionKey,
      ...(index.sortKey ? [index.sortKey] : []),
    ]),
    ...input.localIndexes.map((index) => index.sortKey),
  ];
  const tags = Object.entries(input.tags).map(([key, value]) => ({ Key: key, Value: value }));
  const warm = input.warmThroughput;
  return {
    TableName: input.name,
    AttributeDefinitions: toAttributeDefinitions(keys),
    KeySchema: toKeySchema(input.partitionKey, input.sortKey),
    BillingMode: input.billingMode,
    ProvisionedThroughput: tableThroughput,
    GlobalSecondaryIndexes:
      input.globalIndexes.length > 0
        ? input.globalIndexes.map((index) => toGlobalIndex(index, tableThroughput))
        : undefined,
    LocalSecondaryIndexes:
      input.localIndexes.length > 0
        ? input.localIndexes.map((index) => toLocalIndex(index, input.partitionKey))
        : undefined,
    SSESpecification: toSseSpecification(input.encryption),
    WarmThroughput: warm
      ? {
          ReadUnitsPerSecond: warm.readUnitsPerSecond,
          WriteUnitsPerSecond: warm.writeUnitsPerSecond,
        }
      : undefined,
    ResourcePolicy: input.resourcePolicy,
    TableClass: input.tableClass,
    DeletionProtectionEnabled: input.deletionProtection,
    Tags: tags.length > 0 ? tags : undefined,
  };
}
