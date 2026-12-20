import {
  type AttributeDefinition,
  type BillingMode,
  DescribeTableCommand,
  type KeySchemaElement,
  ListTagsOfResourceCommand,
  type TableDescription,
  type Tag,
} from '@aws-sdk/client-dynamodb';
import type { DynamodbContext } from './dynamodb-context.js';
import { invalidInput } from './dynamodb-errors.js';
import type { KeyAttribute, KeyType } from './dynamodb-expressions.js';

export interface TableKeys {
  partitionKey: KeyAttribute;
  sortKey: KeyAttribute | null;
}

export function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function isErrorNamed(error: unknown, name: string): boolean {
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
export function billingModeOf(description: TableDescription): BillingMode {
  return description.BillingModeSummary?.BillingMode ?? 'PROVISIONED';
}

export function indexKeys(description: TableDescription, indexName: string | undefined): TableKeys {
  if (!indexName) return toTableKeys(description.KeySchema, description.AttributeDefinitions);
  const index = [
    ...(description.GlobalSecondaryIndexes ?? []),
    ...(description.LocalSecondaryIndexes ?? []),
  ].find((candidate) => candidate.IndexName === indexName);
  if (!index) throw invalidInput(`The table does not have the index ${indexName}.`);
  return toTableKeys(index.KeySchema, description.AttributeDefinitions);
}

export async function describeTable(
  context: DynamodbContext,
  tableName: string,
): Promise<TableDescription> {
  const response = await context
    .dynamodb()
    .send(new DescribeTableCommand({ TableName: tableName }));
  if (!response.Table) throw new Error(`DynamoDB returned no description for ${tableName}.`);
  return response.Table;
}

export async function listTags(
  context: DynamodbContext,
  tableArn: string,
): Promise<Record<string, string>> {
  const tags: Tag[] = [];
  let nextToken: string | undefined;
  do {
    const page = await context
      .dynamodb()
      .send(new ListTagsOfResourceCommand({ ResourceArn: tableArn, NextToken: nextToken }));
    tags.push(...(page.Tags ?? []));
    nextToken = page.NextToken;
  } while (nextToken);
  return toTagMap(tags);
}

/**
 * Polls until check() is true or the timeout passes. DynamoDB shows some changes (tags,
 * resource policies) to later reads only after a few seconds.
 */
export async function waitUntil(
  check: () => Promise<boolean>,
  timeoutMs: number,
  pollMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await sleep(pollMs);
  }
}
