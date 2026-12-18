import {
  type BillingMode,
  CreateTableCommand,
  DeleteTableCommand,
  DescribeTimeToLiveCommand,
  type GlobalSecondaryIndexDescription,
  type LocalSecondaryIndexDescription,
  ScanCommand,
  type TableDescription,
  type Tag,
  TagResourceCommand,
  type TimeToLiveDescription,
  UntagResourceCommand,
  type UpdateTableCommandInput,
  UpdateTableCommand,
  UpdateTimeToLiveCommand,
  paginateListTables,
} from '@aws-sdk/client-dynamodb';
import type { SdkItem } from '../attribute-codec.js';
import {
  billingModeOf,
  describeTable,
  isErrorNamed,
  listTags,
  sleep,
  toTableKeys,
} from '../dynamodb-common.js';
import type { DynamodbContext } from '../dynamodb-context.js';
import { invalidInput } from '../dynamodb-errors.js';
import type { KeyAttribute } from '../dynamodb-expressions.js';

// The emulator, like AWS, shows tag changes after a few seconds (3 s when probed)
const TAG_VISIBILITY_TIMEOUT_MS = 10_000;
const TAG_VISIBILITY_POLL_MS = 500;

export type TableClass = 'STANDARD' | 'STANDARD_INFREQUENT_ACCESS';
export type TtlStatus = 'ENABLING' | 'DISABLING' | 'ENABLED' | 'DISABLED';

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
}

export interface TableDetail extends TableSummary {
  indexes: TableIndex[];
  ttl: { status: TtlStatus; attributeName: string | null };
  encryption: { type: 'AWS_OWNED' | 'KMS'; kmsKeyArn: string | null };
  stream: { enabled: boolean; viewType: string | null };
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
}

export interface UpdateTableInput {
  billingMode?: BillingMode;
  readCapacity?: number;
  writeCapacity?: number;
  deletionProtection?: boolean;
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
  };
}

export function toTableDetail(
  description: TableDescription,
  timeToLive: TimeToLiveDescription | undefined,
  tags: Record<string, string>,
): TableDetail {
  const sse = description.SSEDescription;
  const isKms = sse?.SSEType === 'KMS' && sse.Status !== 'DISABLED';
  return {
    ...toTableSummary(description, tags),
    indexes: [
      ...(description.GlobalSecondaryIndexes ?? []).map((index) =>
        toGlobalIndex(index, description),
      ),
      ...(description.LocalSecondaryIndexes ?? []).map((index) => toLocalIndex(index, description)),
    ],
    ttl: {
      status: (timeToLive?.TimeToLiveStatus as TtlStatus | undefined) ?? 'DISABLED',
      attributeName: timeToLive?.AttributeName ?? null,
    },
    encryption: isKms
      ? { type: 'KMS', kmsKeyArn: sse.KMSMasterKeyArn ?? null }
      : { type: 'AWS_OWNED', kmsKeyArn: null },
    stream: {
      enabled: description.StreamSpecification?.StreamEnabled ?? false,
      viewType: description.StreamSpecification?.StreamViewType ?? null,
    },
  };
}

/** The tags to add or change and the keys to remove to get from current to desired. */
export function diffTags(
  current: Record<string, string>,
  desired: Record<string, string>,
): { tagsToSet: Tag[]; keysToRemove: string[] } {
  return {
    tagsToSet: Object.entries(desired)
      .filter(([key, value]) => current[key] !== value)
      .map(([key, value]) => ({ Key: key, Value: value })),
    keysToRemove: Object.keys(current).filter((key) => !(key in desired)),
  };
}

function haveSameTags(first: Record<string, string>, second: Record<string, string>): boolean {
  const firstKeys = Object.keys(first);
  return (
    firstKeys.length === Object.keys(second).length &&
    firstKeys.every((key) => second[key] === first[key])
  );
}

/** The UpdateTable parameters that change something; DynamoDB rejects no-op throughput updates. */
export function buildTableUpdate(
  description: TableDescription,
  input: UpdateTableInput,
): Omit<UpdateTableCommandInput, 'TableName'> | null {
  const update: Omit<UpdateTableCommandInput, 'TableName'> = {};
  if (
    input.deletionProtection !== undefined &&
    input.deletionProtection !== (description.DeletionProtectionEnabled ?? false)
  ) {
    update.DeletionProtectionEnabled = input.deletionProtection;
  }

  const currentMode = billingModeOf(description);
  const targetMode = input.billingMode ?? currentMode;
  if (targetMode === 'PAY_PER_REQUEST' && currentMode !== 'PAY_PER_REQUEST') {
    update.BillingMode = 'PAY_PER_REQUEST';
  }
  if (targetMode === 'PROVISIONED') {
    const current = description.ProvisionedThroughput;
    const readCapacity = input.readCapacity ?? current?.ReadCapacityUnits ?? 0;
    const writeCapacity = input.writeCapacity ?? current?.WriteCapacityUnits ?? 0;
    const isModeChange = currentMode !== 'PROVISIONED';
    const isCapacityChange =
      readCapacity !== current?.ReadCapacityUnits || writeCapacity !== current?.WriteCapacityUnits;
    if (isModeChange || isCapacityChange) {
      if (readCapacity < 1 || writeCapacity < 1) {
        throw invalidInput(
          'Provisioned capacity needs read and write capacity units of at least 1.',
        );
      }
      const throughput = { ReadCapacityUnits: readCapacity, WriteCapacityUnits: writeCapacity };
      update.ProvisionedThroughput = throughput;
      if (isModeChange) {
        update.BillingMode = 'PROVISIONED';
        // Global indexes need capacity of their own once the table leaves on-demand
        const indexes = description.GlobalSecondaryIndexes ?? [];
        if (indexes.length > 0) {
          update.GlobalSecondaryIndexUpdates = indexes.map((index) => ({
            Update: { IndexName: index.IndexName, ProvisionedThroughput: throughput },
          }));
        }
      }
    }
  }
  return Object.keys(update).length > 0 ? update : null;
}

export function createTablesService(context: DynamodbContext) {
  const client = () => context.dynamodb();

  async function listTableNames(): Promise<string[]> {
    const names: string[] = [];
    for await (const page of paginateListTables({ client: client() }, {})) {
      names.push(...(page.TableNames ?? []));
    }
    return names;
  }

  async function countTables(): Promise<number> {
    return (await listTableNames()).length;
  }

  async function describeSummary(tableName: string): Promise<TableSummary | null> {
    try {
      const description = await describeTable(context, tableName);
      const tags = description.TableArn ? await listTags(context, description.TableArn) : {};
      return toTableSummary(description, tags);
    } catch (error) {
      // A table deleted between ListTables and DescribeTable is simply gone from the list
      if (isErrorNamed(error, 'ResourceNotFoundException')) return null;
      throw error;
    }
  }

  async function listTables(): Promise<TableSummary[]> {
    const summaries = await Promise.all((await listTableNames()).map(describeSummary));
    return summaries
      .filter((summary): summary is TableSummary => summary !== null)
      .sort((first, second) => first.name.localeCompare(second.name));
  }

  async function getTable(tableName: string): Promise<TableDetail> {
    const description = await describeTable(context, tableName);
    const [timeToLive, tags] = await Promise.all([
      client().send(new DescribeTimeToLiveCommand({ TableName: tableName })),
      description.TableArn ? listTags(context, description.TableArn) : Promise.resolve({}),
    ]);
    return toTableDetail(description, timeToLive.TimeToLiveDescription, tags);
  }

  async function createTable(input: CreateTableInput): Promise<void> {
    const keys = [input.partitionKey, ...(input.sortKey ? [input.sortKey] : [])];
    const isProvisioned = input.billingMode === 'PROVISIONED';
    const tags = Object.entries(input.tags).map(([key, value]) => ({ Key: key, Value: value }));
    await client().send(
      new CreateTableCommand({
        TableName: input.name,
        AttributeDefinitions: keys.map((key) => ({
          AttributeName: key.name,
          AttributeType: key.type,
        })),
        KeySchema: [
          { AttributeName: input.partitionKey.name, KeyType: 'HASH' },
          ...(input.sortKey
            ? [{ AttributeName: input.sortKey.name, KeyType: 'RANGE' as const }]
            : []),
        ],
        BillingMode: input.billingMode,
        ProvisionedThroughput: isProvisioned
          ? {
              ReadCapacityUnits: input.readCapacity,
              WriteCapacityUnits: input.writeCapacity,
            }
          : undefined,
        TableClass: input.tableClass,
        DeletionProtectionEnabled: input.deletionProtection,
        Tags: tags.length > 0 ? tags : undefined,
      }),
    );
  }

  async function updateTable(tableName: string, input: UpdateTableInput): Promise<void> {
    const update = buildTableUpdate(await describeTable(context, tableName), input);
    if (!update) return;
    await client().send(new UpdateTableCommand({ TableName: tableName, ...update }));
  }

  async function deleteTable(tableName: string): Promise<void> {
    await client().send(new DeleteTableCommand({ TableName: tableName }));
  }

  async function updateTimeToLive(
    tableName: string,
    input: { enabled: boolean; attributeName: string },
  ): Promise<void> {
    await client().send(
      new UpdateTimeToLiveCommand({
        TableName: tableName,
        TimeToLiveSpecification: { Enabled: input.enabled, AttributeName: input.attributeName },
      }),
    );
  }

  /** Replaces the table's tags, then waits until the change is visible to later reads. */
  async function setTags(tableName: string, tags: Record<string, string>): Promise<void> {
    const { TableArn: tableArn } = await describeTable(context, tableName);
    if (!tableArn) throw new Error(`Table ${tableName} has no ARN.`);
    const { tagsToSet, keysToRemove } = diffTags(await listTags(context, tableArn), tags);
    if (tagsToSet.length === 0 && keysToRemove.length === 0) return;

    if (keysToRemove.length > 0) {
      await client().send(
        new UntagResourceCommand({ ResourceArn: tableArn, TagKeys: keysToRemove }),
      );
    }
    if (tagsToSet.length > 0) {
      await client().send(new TagResourceCommand({ ResourceArn: tableArn, Tags: tagsToSet }));
    }

    const deadline = Date.now() + TAG_VISIBILITY_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (haveSameTags(await listTags(context, tableArn), tags)) return;
      await sleep(TAG_VISIBILITY_POLL_MS);
    }
  }

  /** Counts every item with COUNT scans, unlike the ItemCount DynamoDB refreshes periodically. */
  async function countItems(tableName: string): Promise<number> {
    let count = 0;
    let exclusiveStartKey: SdkItem | undefined;
    do {
      const response = await client().send(
        new ScanCommand({
          TableName: tableName,
          Select: 'COUNT',
          ExclusiveStartKey: exclusiveStartKey,
        }),
      );
      count += response.Count ?? 0;
      exclusiveStartKey = response.LastEvaluatedKey;
    } while (exclusiveStartKey);
    return count;
  }

  return {
    countTables,
    listTables,
    getTable,
    createTable,
    updateTable,
    deleteTable,
    updateTimeToLive,
    setTags,
    countItems,
  };
}

export type TablesService = ReturnType<typeof createTablesService>;
