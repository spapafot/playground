import {
  type AttributeDefinition,
  BatchWriteItemCommand,
  type BillingMode,
  CreateTableCommand,
  DeleteTableCommand,
  DescribeTableCommand,
  DescribeTimeToLiveCommand,
  type DynamoDBClient,
  GetItemCommand,
  type GlobalSecondaryIndexDescription,
  type KeySchemaElement,
  ListTagsOfResourceCommand,
  type LocalSecondaryIndexDescription,
  PutItemCommand,
  QueryCommand,
  ScanCommand,
  type TableDescription,
  type Tag,
  TagResourceCommand,
  type TimeToLiveDescription,
  UntagResourceCommand,
  type UpdateTableCommandInput,
  UpdateTableCommand,
  UpdateTimeToLiveCommand,
  type WriteRequest,
  paginateListTables,
} from '@aws-sdk/client-dynamodb';
import {
  fromSdkItem,
  itemSchema,
  type SdkItem,
  toSdkItem,
  type WireItem,
} from './attribute-codec.js';
import { DynamodbRequestError, invalidInput } from './dynamodb-errors.js';
import {
  buildExpressions,
  type ItemFilter,
  type KeyAttribute,
  type KeyType,
  type SortKeyCondition,
} from './dynamodb-expressions.js';

const BATCH_WRITE_LIMIT = 25;
const BATCH_RETRY_ATTEMPTS = 5;
const BATCH_RETRY_BASE_DELAY_MS = 50;
// The emulator, like AWS, shows tag changes after a few seconds (3 s when probed)
const TAG_VISIBILITY_TIMEOUT_MS = 10_000;
const TAG_VISIBILITY_POLL_MS = 500;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_INTERNAL_ERROR = 500;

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

export interface ScanInput {
  indexName?: string;
  projection?: string[];
  filters: ItemFilter[];
  limit: number;
  nextToken?: string;
}

export interface QueryInput extends ScanInput {
  partitionKeyValue: string;
  sortKey?: { condition: SortKeyCondition; value: string; value2?: string };
  scanIndexForward?: boolean;
}

export interface ItemPage {
  items: WireItem[];
  nextToken: string | null;
  count: number;
  scannedCount: number;
}

export type PutItemMode = 'create' | 'replace';

interface TableKeys {
  partitionKey: KeyAttribute;
  sortKey: KeyAttribute | null;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function isErrorNamed(error: unknown, name: string): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === name;
}

/** Looks up the key schema's attribute types, which only AttributeDefinitions carry. */
export function toTableKeys(
  keySchema: KeySchemaElement[] | undefined,
  attributeDefinitions: AttributeDefinition[] | undefined,
): TableKeys {
  const typeOf = (attributeName: string): KeyType => {
    const definition = attributeDefinitions?.find(
      (attribute) => attribute.AttributeName === attributeName,
    );
    return (definition?.AttributeType as KeyType | undefined) ?? 'S';
  };
  const keyOf = (keyType: 'HASH' | 'RANGE'): KeyAttribute | null => {
    const element = keySchema?.find((key) => key.KeyType === keyType);
    if (!element?.AttributeName) return null;
    return { name: element.AttributeName, type: typeOf(element.AttributeName) };
  };
  return {
    partitionKey: keyOf('HASH') ?? { name: '', type: 'S' },
    sortKey: keyOf('RANGE'),
  };
}

export function toTagMap(tags: Tag[]): Record<string, string> {
  return Object.fromEntries(tags.map((tag) => [tag.Key ?? '', tag.Value ?? '']));
}

/** A table without a BillingModeSummary was created with provisioned capacity. */
function billingModeOf(description: TableDescription): BillingMode {
  return description.BillingModeSummary?.BillingMode ?? 'PROVISIONED';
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

/** base64url(JSON) of the LastEvaluatedKey in wire format, so binary keys survive. */
export function encodeNextToken(lastEvaluatedKey: SdkItem | undefined): string | null {
  if (!lastEvaluatedKey || Object.keys(lastEvaluatedKey).length === 0) return null;
  return Buffer.from(JSON.stringify(fromSdkItem(lastEvaluatedKey))).toString('base64url');
}

export function decodeNextToken(nextToken: string | undefined): SdkItem | undefined {
  if (!nextToken) return undefined;
  try {
    const parsed = itemSchema.parse(JSON.parse(Buffer.from(nextToken, 'base64url').toString()));
    return toSdkItem(parsed);
  } catch {
    throw invalidInput('nextToken: the page token is not valid.');
  }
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

/** Identifies a key regardless of attribute order, to drop repeated keys before a batch. */
function canonicalKey(key: WireItem): string {
  return JSON.stringify(
    Object.keys(key)
      .sort()
      .map((name) => [name, key[name]]),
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

function indexKeys(description: TableDescription, indexName: string | undefined): TableKeys {
  if (!indexName) return toTableKeys(description.KeySchema, description.AttributeDefinitions);
  const index = [
    ...(description.GlobalSecondaryIndexes ?? []),
    ...(description.LocalSecondaryIndexes ?? []),
  ].find((candidate) => candidate.IndexName === indexName);
  if (!index) throw invalidInput(`The table does not have the index ${indexName}.`);
  return toTableKeys(index.KeySchema, description.AttributeDefinitions);
}

export function createDynamodbService(getClient: () => DynamoDBClient) {
  async function describeTable(tableName: string): Promise<TableDescription> {
    const response = await getClient().send(new DescribeTableCommand({ TableName: tableName }));
    if (!response.Table) throw new Error(`DynamoDB returned no description for ${tableName}.`);
    return response.Table;
  }

  async function listTags(tableArn: string): Promise<Record<string, string>> {
    const tags: Tag[] = [];
    let nextToken: string | undefined;
    do {
      const page = await getClient().send(
        new ListTagsOfResourceCommand({ ResourceArn: tableArn, NextToken: nextToken }),
      );
      tags.push(...(page.Tags ?? []));
      nextToken = page.NextToken;
    } while (nextToken);
    return toTagMap(tags);
  }

  async function listTableNames(): Promise<string[]> {
    const names: string[] = [];
    for await (const page of paginateListTables({ client: getClient() }, {})) {
      names.push(...(page.TableNames ?? []));
    }
    return names;
  }

  async function countTables(): Promise<number> {
    return (await listTableNames()).length;
  }

  async function describeSummary(tableName: string): Promise<TableSummary | null> {
    try {
      const description = await describeTable(tableName);
      const tags = description.TableArn ? await listTags(description.TableArn) : {};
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
    const description = await describeTable(tableName);
    const [timeToLive, tags] = await Promise.all([
      getClient().send(new DescribeTimeToLiveCommand({ TableName: tableName })),
      description.TableArn ? listTags(description.TableArn) : Promise.resolve({}),
    ]);
    return toTableDetail(description, timeToLive.TimeToLiveDescription, tags);
  }

  async function createTable(input: CreateTableInput): Promise<void> {
    const keys = [input.partitionKey, ...(input.sortKey ? [input.sortKey] : [])];
    const isProvisioned = input.billingMode === 'PROVISIONED';
    const tags = Object.entries(input.tags).map(([key, value]) => ({ Key: key, Value: value }));
    await getClient().send(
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
    const update = buildTableUpdate(await describeTable(tableName), input);
    if (!update) return;
    await getClient().send(new UpdateTableCommand({ TableName: tableName, ...update }));
  }

  async function deleteTable(tableName: string): Promise<void> {
    await getClient().send(new DeleteTableCommand({ TableName: tableName }));
  }

  async function updateTimeToLive(
    tableName: string,
    input: { enabled: boolean; attributeName: string },
  ): Promise<void> {
    await getClient().send(
      new UpdateTimeToLiveCommand({
        TableName: tableName,
        TimeToLiveSpecification: { Enabled: input.enabled, AttributeName: input.attributeName },
      }),
    );
  }

  /** Replaces the table's tags, then waits until the change is visible to later reads. */
  async function setTags(tableName: string, tags: Record<string, string>): Promise<void> {
    const { TableArn: tableArn } = await describeTable(tableName);
    if (!tableArn) throw new Error(`Table ${tableName} has no ARN.`);
    const { tagsToSet, keysToRemove } = diffTags(await listTags(tableArn), tags);
    if (tagsToSet.length === 0 && keysToRemove.length === 0) return;

    if (keysToRemove.length > 0) {
      await getClient().send(
        new UntagResourceCommand({ ResourceArn: tableArn, TagKeys: keysToRemove }),
      );
    }
    if (tagsToSet.length > 0) {
      await getClient().send(new TagResourceCommand({ ResourceArn: tableArn, Tags: tagsToSet }));
    }

    const deadline = Date.now() + TAG_VISIBILITY_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (haveSameTags(await listTags(tableArn), tags)) return;
      await sleep(TAG_VISIBILITY_POLL_MS);
    }
  }

  /** Counts every item with COUNT scans, unlike the ItemCount DynamoDB refreshes periodically. */
  async function countItems(tableName: string): Promise<number> {
    let count = 0;
    let exclusiveStartKey: SdkItem | undefined;
    do {
      const response = await getClient().send(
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

  function toItemPage(response: {
    Items?: SdkItem[];
    LastEvaluatedKey?: SdkItem;
    Count?: number;
    ScannedCount?: number;
  }): ItemPage {
    return {
      items: (response.Items ?? []).map(fromSdkItem),
      nextToken: encodeNextToken(response.LastEvaluatedKey),
      count: response.Count ?? 0,
      scannedCount: response.ScannedCount ?? 0,
    };
  }

  async function scan(tableName: string, input: ScanInput): Promise<ItemPage> {
    const response = await getClient().send(
      new ScanCommand({
        TableName: tableName,
        IndexName: input.indexName,
        Limit: input.limit,
        ExclusiveStartKey: decodeNextToken(input.nextToken),
        ...buildExpressions({ filters: input.filters, projection: input.projection }),
      }),
    );
    return toItemPage(response);
  }

  async function query(tableName: string, input: QueryInput): Promise<ItemPage> {
    const keys = indexKeys(await describeTable(tableName), input.indexName);
    const response = await getClient().send(
      new QueryCommand({
        TableName: tableName,
        IndexName: input.indexName,
        Limit: input.limit,
        ScanIndexForward: input.scanIndexForward,
        ExclusiveStartKey: decodeNextToken(input.nextToken),
        ...buildExpressions({
          filters: input.filters,
          projection: input.projection,
          keyCondition: {
            partitionKey: keys.partitionKey,
            partitionKeyValue: input.partitionKeyValue,
            sortKey: keys.sortKey ?? undefined,
            sortKeyCondition: input.sortKey,
          },
        }),
      }),
    );
    return toItemPage(response);
  }

  async function getItem(tableName: string, key: WireItem): Promise<WireItem> {
    const response = await getClient().send(
      new GetItemCommand({ TableName: tableName, Key: toSdkItem(key), ConsistentRead: true }),
    );
    if (!response.Item) {
      throw new DynamodbRequestError('ItemNotFound', 'The item does not exist.', HTTP_NOT_FOUND);
    }
    return fromSdkItem(response.Item);
  }

  /** "create" refuses an existing key and "replace" a missing one, through a condition. */
  async function putItem(tableName: string, item: WireItem, mode: PutItemMode): Promise<void> {
    const { partitionKey } = indexKeys(await describeTable(tableName), undefined);
    const condition = mode === 'create' ? 'attribute_not_exists(#pk)' : 'attribute_exists(#pk)';
    try {
      await getClient().send(
        new PutItemCommand({
          TableName: tableName,
          Item: toSdkItem(item),
          ConditionExpression: condition,
          ExpressionAttributeNames: { '#pk': partitionKey.name },
        }),
      );
    } catch (error) {
      if (!isErrorNamed(error, 'ConditionalCheckFailedException')) throw error;
      const message =
        mode === 'create'
          ? 'An item with the same key already exists.'
          : 'The item does not exist anymore.';
      throw new DynamodbRequestError('ConditionalCheckFailedException', message, HTTP_CONFLICT);
    }
  }

  async function writeBatch(tableName: string, requests: WriteRequest[]): Promise<void> {
    let pending = requests;
    for (let attempt = 0; attempt < BATCH_RETRY_ATTEMPTS && pending.length > 0; attempt += 1) {
      if (attempt > 0) await sleep(BATCH_RETRY_BASE_DELAY_MS * 2 ** attempt);
      const response = await getClient().send(
        new BatchWriteItemCommand({ RequestItems: { [tableName]: pending } }),
      );
      pending = response.UnprocessedItems?.[tableName] ?? [];
    }
    if (pending.length > 0) {
      throw new DynamodbRequestError(
        'UnprocessedItems',
        `${pending.length} item(s) could not be deleted. Try again.`,
        HTTP_INTERNAL_ERROR,
      );
    }
  }

  /** Deletes items by key in batches of 25, retrying what DynamoDB leaves unprocessed. */
  async function deleteItems(tableName: string, keys: WireItem[]): Promise<number> {
    const uniqueKeys = [...new Map(keys.map((key) => [canonicalKey(key), key])).values()];
    for (let start = 0; start < uniqueKeys.length; start += BATCH_WRITE_LIMIT) {
      const chunk = uniqueKeys.slice(start, start + BATCH_WRITE_LIMIT);
      await writeBatch(
        tableName,
        chunk.map((key) => ({ DeleteRequest: { Key: toSdkItem(key) } })),
      );
    }
    return uniqueKeys.length;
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
    scan,
    query,
    getItem,
    putItem,
    deleteItems,
  };
}

export type DynamodbService = ReturnType<typeof createDynamodbService>;
