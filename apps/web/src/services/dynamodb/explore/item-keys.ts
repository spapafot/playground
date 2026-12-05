import type { AttributeValue, Item, KeyAttribute, TableDetail } from '../dynamodb-types';

export interface KeySchema {
  partitionKey: KeyAttribute;
  sortKey: KeyAttribute | null;
}

export function getTableKeySchema(table: TableDetail): KeySchema {
  return { partitionKey: table.partitionKey, sortKey: table.sortKey };
}

/** The keys of the table, or of the index when one is chosen and exists. */
export function getKeySchema(table: TableDetail, indexName: string | null): KeySchema {
  const index = indexName ? table.indexes.find((candidate) => candidate.name === indexName) : null;
  return index
    ? { partitionKey: index.partitionKey, sortKey: index.sortKey }
    : getTableKeySchema(table);
}

export function getKeyNames(keySchema: KeySchema): string[] {
  return keySchema.sortKey
    ? [keySchema.partitionKey.name, keySchema.sortKey.name]
    : [keySchema.partitionKey.name];
}

/** The primary key attributes of an item, as GetItem and DeleteItem expect them. */
export function extractKey(item: Item, keySchema: KeySchema): Item {
  const key: Item = {};
  for (const keyName of getKeyNames(keySchema)) {
    const value = item[keyName];
    if (value) {
      key[keyName] = value;
    }
  }
  return key;
}

/** A stable id for a row, built from the item's primary key. */
export function getItemId(item: Item, keySchema: KeySchema): string {
  return JSON.stringify(getKeyNames(keySchema).map((keyName) => item[keyName] ?? null));
}

function describeScalar(value: AttributeValue): string {
  if ('S' in value) return value.S;
  if ('N' in value) return value.N;
  if ('B' in value) return value.B;
  return JSON.stringify(value);
}

/** "pk = user#1, sk = 10", for messages about a specific item. */
export function describeKey(key: Item): string {
  return Object.entries(key)
    .map(([name, value]) => `${name} = ${describeScalar(value)}`)
    .join(', ');
}
