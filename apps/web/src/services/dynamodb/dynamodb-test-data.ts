import type { Item, ItemPage, TableDetail, TableSummary } from './dynamodb-types';

export const TABLES_API_PATH = '/api/dynamodb/tables';

export function tableApiPath(tableName: string): string {
  return `${TABLES_API_PATH}/${encodeURIComponent(tableName)}`;
}

/** Builds a table as GET /api/dynamodb/tables lists it, for tests. */
export function createTableSummary(changes: Partial<TableSummary> = {}): TableSummary {
  const name = changes.name ?? 'orders';
  return {
    name,
    arn: `arn:aws:dynamodb:us-east-1:000000000000:table/${name}`,
    status: 'ACTIVE',
    partitionKey: { name: 'pk', type: 'S' },
    sortKey: { name: 'sk', type: 'N' },
    indexCount: 0,
    deletionProtection: false,
    billingMode: 'PAY_PER_REQUEST',
    readCapacity: null,
    writeCapacity: null,
    sizeBytes: 403,
    itemCount: 1,
    tableClass: 'STANDARD',
    createdAt: '2026-11-14T08:00:00.000Z',
    tags: {},
    ...changes,
  };
}

/** Builds a table as GET /api/dynamodb/tables/:name returns it, for tests. */
export function createTableDetail(changes: Partial<TableDetail> = {}): TableDetail {
  return {
    ...createTableSummary(changes),
    indexes: [],
    ttl: { status: 'DISABLED', attributeName: null },
    encryption: { type: 'AWS_OWNED', kmsKeyArn: null },
    stream: { enabled: false, viewType: null, arn: null },
    ...changes,
  };
}

/** An item of the default test table (pk String, sk Number) with every attribute type. */
export function createItem(index: number, changes: Item = {}): Item {
  return {
    pk: { S: `user#${index}` },
    sk: { N: String(index) },
    name: { S: `User ${index}` },
    active: { BOOL: index % 2 === 0 },
    ...changes,
  };
}

export function createItemPage(items: Item[], nextToken: string | null = null): ItemPage {
  return { items, nextToken, count: items.length, scannedCount: items.length };
}
