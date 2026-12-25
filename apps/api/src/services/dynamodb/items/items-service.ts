import { isDeepStrictEqual } from 'node:util';
import {
  BatchWriteItemCommand,
  ConditionalCheckFailedException,
  GetItemCommand,
  PutItemCommand,
  QueryCommand,
  ScanCommand,
  SearchVectorsCommand,
  UpdateItemCommand,
  type UpdateItemCommandInput,
  type WriteRequest,
} from '@aws-sdk/client-dynamodb';
import { assertLoadedState, changedSinceOpenedError } from '../../shared/loaded-state.js';
import {
  fromSdkItem,
  itemSchema,
  type SdkItem,
  toSdkItem,
  toSdkValue,
  type WireItem,
} from '../attribute-codec.js';
import { describeTable, indexKeys, isErrorNamed, sleep } from '../dynamodb-common.js';
import type { DynamodbContext } from '../dynamodb-context.js';
import { DynamodbRequestError, invalidInput } from '../dynamodb-errors.js';
import {
  buildExpressions,
  type ItemFilter,
  type SortKeyCondition,
} from '../dynamodb-expressions.js';

const BATCH_WRITE_LIMIT = 25;
const BATCH_RETRY_ATTEMPTS = 5;
const BATCH_RETRY_BASE_DELAY_MS = 50;
// UpdateItem refuses expressions of more than 4 KB or 300 operators
const MAX_UPDATED_ATTRIBUTES = 100;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_INTERNAL_ERROR = 500;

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

export interface VectorSearchInput {
  indexName: string;
  /** The vector to compare with, as numbers; its length must match the index's dimensions. */
  vector: number[];
  topK: number;
}

export interface VectorSearchResult {
  item: WireItem;
  /** How close the item's vector is, by the index's distance function. */
  score: number | null;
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

/** Identifies a key regardless of attribute order, to drop repeated keys before a batch. */
function canonicalKey(key: WireItem): string {
  return JSON.stringify(
    Object.keys(key)
      .sort()
      .map((name) => [name, key[name]]),
  );
}

function missingItemError(): DynamodbRequestError {
  return new DynamodbRequestError(
    'ConditionalCheckFailedException',
    'The item does not exist anymore.',
    HTTP_CONFLICT,
  );
}

/** Sets or removes the changed attributes, on the condition that each has the loaded value. */
function buildItemUpdate(
  partitionKeyName: string,
  changedNames: string[],
  item: WireItem,
  loaded: WireItem,
): Pick<
  UpdateItemCommandInput,
  | 'UpdateExpression'
  | 'ConditionExpression'
  | 'ExpressionAttributeNames'
  | 'ExpressionAttributeValues'
> {
  const names: Record<string, string> = { '#pk': partitionKeyName };
  const values: SdkItem = {};
  const assignments: string[] = [];
  const removals: string[] = [];
  const conditions = ['attribute_exists(#pk)'];
  changedNames.forEach((name, index) => {
    names[`#a${index}`] = name;
    const [loadedValue, newValue] = [loaded[name], item[name]];
    if (newValue) {
      values[`:n${index}`] = toSdkValue(newValue);
      assignments.push(`#a${index} = :n${index}`);
    } else {
      removals.push(`#a${index}`);
    }
    if (loadedValue) {
      values[`:l${index}`] = toSdkValue(loadedValue);
      conditions.push(`#a${index} = :l${index}`);
    } else {
      conditions.push(`attribute_not_exists(#a${index})`);
    }
  });
  return {
    UpdateExpression: [
      ...(assignments.length > 0 ? [`SET ${assignments.join(', ')}`] : []),
      ...(removals.length > 0 ? [`REMOVE ${removals.join(', ')}`] : []),
    ].join(' '),
    ConditionExpression: conditions.join(' AND '),
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  };
}

export function createItemsService(context: DynamodbContext) {
  const client = () => context.dynamodb();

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
    const response = await client().send(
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
    const keys = indexKeys(await describeTable(context, tableName), input.indexName);
    const response = await client().send(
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
    const response = await client().send(
      new GetItemCommand({ TableName: tableName, Key: toSdkItem(key), ConsistentRead: true }),
    );
    if (!response.Item) {
      throw new DynamodbRequestError('ItemNotFound', 'The item does not exist.', HTTP_NOT_FOUND);
    }
    return fromSdkItem(response.Item);
  }

  /**
   * Saves what changed between the item that the page showed and the edited one, so an attribute
   * that an application changed in the meantime stays that way. A changed attribute that has
   * another value by now is refused.
   */
  async function updateItem(tableName: string, item: WireItem, loaded: WireItem): Promise<void> {
    const changedNames = [...new Set([...Object.keys(loaded), ...Object.keys(item)])].filter(
      (name) => !isDeepStrictEqual(loaded[name], item[name]),
    );
    if (changedNames.length === 0) return;
    const keys = indexKeys(await describeTable(context, tableName), undefined);
    const keyNames = [keys.partitionKey.name, ...(keys.sortKey ? [keys.sortKey.name] : [])];
    if (changedNames.some((name) => keyNames.includes(name))) {
      throw invalidInput("The key of an item can't be changed.");
    }
    const key = Object.fromEntries(
      Object.entries(item).filter(([name]) => keyNames.includes(name)),
    );
    if (changedNames.length > MAX_UPDATED_ATTRIBUTES) {
      assertLoadedState('The item', loaded, await getItem(tableName, key));
      return putItem(tableName, item, 'replace');
    }
    try {
      await client().send(
        new UpdateItemCommand({
          TableName: tableName,
          Key: toSdkItem(key),
          ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
          ...buildItemUpdate(keys.partitionKey.name, changedNames, item, loaded),
        }),
      );
    } catch (error) {
      if (!(error instanceof ConditionalCheckFailedException)) throw error;
      throw error.Item ? changedSinceOpenedError('The item') : missingItemError();
    }
  }

  /** "create" refuses an existing key and "replace" a missing one, through a condition. */
  async function putItem(
    tableName: string,
    item: WireItem,
    mode: PutItemMode,
    loaded?: WireItem,
  ): Promise<void> {
    if (mode === 'replace' && loaded) return updateItem(tableName, item, loaded);
    const { partitionKey } = indexKeys(await describeTable(context, tableName), undefined);
    const condition = mode === 'create' ? 'attribute_not_exists(#pk)' : 'attribute_exists(#pk)';
    try {
      await client().send(
        new PutItemCommand({
          TableName: tableName,
          Item: toSdkItem(item),
          ConditionExpression: condition,
          ExpressionAttributeNames: { '#pk': partitionKey.name },
        }),
      );
    } catch (error) {
      if (!isErrorNamed(error, 'ConditionalCheckFailedException')) throw error;
      if (mode === 'replace') throw missingItemError();
      throw new DynamodbRequestError(
        'ConditionalCheckFailedException',
        'An item with the same key already exists.',
        HTTP_CONFLICT,
      );
    }
  }

  async function writeBatch(tableName: string, requests: WriteRequest[]): Promise<void> {
    let pending = requests;
    for (let attempt = 0; attempt < BATCH_RETRY_ATTEMPTS && pending.length > 0; attempt += 1) {
      if (attempt > 0) await sleep(BATCH_RETRY_BASE_DELAY_MS * 2 ** attempt);
      const response = await client().send(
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

  async function searchVectors(
    tableName: string,
    input: VectorSearchInput,
  ): Promise<VectorSearchResult[]> {
    const response = await client().send(
      new SearchVectorsCommand({
        TableName: tableName,
        IndexName: input.indexName,
        SearchVector: input.vector.map((value) => ({ N: String(value) })),
        TopK: input.topK,
      }),
    );
    return (response.SearchResults ?? []).map((result) => ({
      item: fromSdkItem(result.Item ?? {}),
      score: result.Score ?? null,
    }));
  }

  return { scan, query, getItem, putItem, deleteItems, searchVectors };
}

export type ItemsService = ReturnType<typeof createItemsService>;
