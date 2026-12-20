import type {
  Backup,
  BulkOperation,
  Item,
  ItemPage,
  TableDetail,
  TableExport,
  TableIndex,
  TableImport,
  TableSummary,
} from './dynamodb-types';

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
    tableId: 'a1b2c3d4-0000-4000-8000-000000000000',
    indexes: [],
    vectorIndexes: [],
    ttl: { status: 'DISABLED', attributeName: null },
    encryption: { type: 'AWS_OWNED', kmsKeyArn: null },
    stream: { enabled: false, viewType: null, arn: null },
    warmThroughput: { readUnitsPerSecond: 12000, writeUnitsPerSecond: 4000, status: 'ACTIVE' },
    pointInTimeRecovery: {
      enabled: false,
      recoveryPeriodInDays: null,
      earliestRestorableTime: null,
      latestRestorableTime: null,
    },
    hasResourcePolicy: false,
    ...changes,
  };
}

/** An on-demand global index with the default warm throughput of a new index. */
export function createGlobalIndex(changes: Partial<TableIndex> = {}): TableIndex {
  return {
    name: 'by-customer',
    kind: 'GSI',
    status: 'ACTIVE',
    partitionKey: { name: 'customerId', type: 'S' },
    sortKey: null,
    projectionType: 'ALL',
    nonKeyAttributes: [],
    readCapacity: null,
    writeCapacity: null,
    sizeBytes: 0,
    itemCount: 0,
    warmThroughput: { readUnitsPerSecond: 12000, writeUnitsPerSecond: 4000, status: 'ACTIVE' },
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

const TEST_TABLE_ARN_PREFIX = 'arn:aws:dynamodb:us-east-1:000000000000:table';

/** A backup of the orders table, for tests. */
export function createBackup(name: string, changes: Partial<Backup> = {}): Backup {
  const tableName = changes.tableName ?? 'orders';
  return {
    arn: `${TEST_TABLE_ARN_PREFIX}/${tableName}/backup/01766131200000-${name}`,
    name,
    status: 'AVAILABLE',
    type: 'USER',
    tableName,
    tableArn: `${TEST_TABLE_ARN_PREFIX}/${tableName}`,
    sizeBytes: 806,
    createdAt: '2026-12-19T08:00:00.000Z',
    expiresAt: null,
    ...changes,
  };
}

/** A completed full export of the orders table, for tests. */
export function createExport(id: string, changes: Partial<TableExport> = {}): TableExport {
  const tableName = changes.tableName ?? 'orders';
  return {
    arn: `${TEST_TABLE_ARN_PREFIX}/${tableName}/export/${id}`,
    status: 'COMPLETED',
    tableName,
    tableArn: `${TEST_TABLE_ARN_PREFIX}/${tableName}`,
    s3Bucket: 'exports-bucket',
    s3Prefix: 'orders',
    format: 'DYNAMODB_JSON',
    type: 'FULL_EXPORT',
    exportTime: '2026-12-19T08:00:00.000Z',
    startTime: '2026-12-19T08:00:01.000Z',
    endTime: '2026-12-19T08:00:05.000Z',
    itemCount: 2,
    billedSizeBytes: 806,
    manifest: 'orders/AWSDynamoDB/manifest-summary.json',
    sseAlgorithm: 'AES256',
    kmsKeyId: null,
    failureMessage: null,
    incremental: null,
    ...changes,
  };
}

/** A completed CSV import into a new table, for tests. */
export function createImport(id: string, changes: Partial<TableImport> = {}): TableImport {
  const tableName = changes.tableName ?? 'imported';
  return {
    arn: `${TEST_TABLE_ARN_PREFIX}/${tableName}/import/${id}`,
    status: 'COMPLETED',
    tableName,
    tableArn: `${TEST_TABLE_ARN_PREFIX}/${tableName}`,
    s3Bucket: 'imports-bucket',
    s3KeyPrefix: 'data/',
    format: 'CSV',
    compression: 'NONE',
    startTime: '2026-12-19T08:00:00.000Z',
    endTime: '2026-12-19T08:00:04.000Z',
    processedItemCount: 3,
    importedItemCount: 3,
    processedSizeBytes: 120,
    errorCount: 0,
    failureMessage: null,
    ...changes,
  };
}

/** A bulk put into the orders table that is still running, for tests. */
export function createBulkOperation(
  id: string,
  changes: Partial<BulkOperation> = {},
): BulkOperation {
  const tableName = changes.tableName ?? 'orders';
  return {
    arn: `${TEST_TABLE_ARN_PREFIX}/${tableName}/bulk-operation/${id}`,
    status: 'IN_PROGRESS',
    tableName,
    inputBucket: 'input-bucket',
    inputPrefix: 'items/',
    inputFormat: 'DYNAMODB_JSON',
    outputBucket: 'output-bucket',
    outputPrefix: 'results/',
    outputTypes: ['ERROR'],
    startTime: '2026-12-19T08:00:00.000Z',
    endTime: null,
    processedItemCount: 1,
    failedItemCount: 0,
    processedInputBytes: 40,
    totalInputBytes: 120,
    performanceTier: 'STANDARD',
    maxWriteRequestUnits: null,
    failureMessage: null,
    ...changes,
  };
}
