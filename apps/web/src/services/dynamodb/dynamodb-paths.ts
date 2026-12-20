import type { Item } from './dynamodb-types';

export const DYNAMODB_BASE_PATH = '/dynamodb';

const TABLES_PATH = `${DYNAMODB_BASE_PATH}/tables`;
const EXPLORE_PATH = `${DYNAMODB_BASE_PATH}/explore`;
const BACKUPS_PATH = `${DYNAMODB_BASE_PATH}/backups`;
const EXPORTS_PATH = `${DYNAMODB_BASE_PATH}/exports`;
const IMPORTS_PATH = `${DYNAMODB_BASE_PATH}/imports`;
const BULK_OPERATIONS_PATH = `${DYNAMODB_BASE_PATH}/bulk-put-items`;
const TABLE_PARAM = 'table';
const KEY_PARAM = 'key';
const TAB_PARAM = 'tab';

export const TABLE_TAB_IDS = [
  'overview',
  'indexes',
  'monitor',
  'backups',
  'exports',
  'permissions',
] as const;

export type TableTabId = (typeof TABLE_TAB_IDS)[number];

function tablePath(tableName: string): string {
  return `${TABLES_PATH}/${encodeURIComponent(tableName)}`;
}

function explorePath(tableName: string): string {
  return `${EXPLORE_PATH}/${encodeURIComponent(tableName)}`;
}

/** Pages started from a table keep its name in the query, to fill in the form. */
function forTable(path: string, tableName?: string): string {
  return tableName
    ? `${path}?${new URLSearchParams({ [TABLE_PARAM]: tableName }).toString()}`
    : path;
}

function byArn(path: string, arn: string): string {
  return `${path}/${encodeURIComponent(arn)}`;
}

function withKey(path: string, key: Item): string {
  return `${path}?${new URLSearchParams({ [KEY_PARAM]: JSON.stringify(key) }).toString()}`;
}

export const dynamodbPaths = {
  tables: TABLES_PATH,
  // "create" is not a valid target for the :name routes; register this pattern before them.
  createTable: `${TABLES_PATH}/create`,
  tablePattern: `${TABLES_PATH}/:name`,
  editCapacityPattern: `${TABLES_PATH}/:name/edit-capacity`,
  editPitrPattern: `${TABLES_PATH}/:name/edit-pitr`,
  manageEncryptionPattern: `${TABLES_PATH}/:name/manage-encryption`,
  updateTableClassPattern: `${TABLES_PATH}/:name/update-table-class`,
  editWarmThroughputPattern: `${TABLES_PATH}/:name/edit-warm-throughput`,
  editPolicyPattern: `${TABLES_PATH}/:name/edit-policy`,
  createIndexPattern: `${TABLES_PATH}/:name/create-index`,
  createVectorIndexPattern: `${TABLES_PATH}/:name/create-vector-index`,
  createTriggerPattern: `${TABLES_PATH}/:name/create-trigger`,
  restorePointInTimePattern: `${TABLES_PATH}/:name/restore`,
  dashboard: `${DYNAMODB_BASE_PATH}/dashboard`,
  partiqlEditor: `${DYNAMODB_BASE_PATH}/partiql`,
  backups: BACKUPS_PATH,
  createBackupPath: `${BACKUPS_PATH}/create`,
  restoreBackupPattern: `${BACKUPS_PATH}/:arn/restore`,
  exports: EXPORTS_PATH,
  exportTablePath: `${EXPORTS_PATH}/create`,
  exportPattern: `${EXPORTS_PATH}/:arn`,
  imports: IMPORTS_PATH,
  importTable: `${IMPORTS_PATH}/create`,
  importPattern: `${IMPORTS_PATH}/:arn`,
  bulkOperations: BULK_OPERATIONS_PATH,
  startBulkPutPath: `${BULK_OPERATIONS_PATH}/create`,
  bulkOperationPattern: `${BULK_OPERATIONS_PATH}/:arn`,
  exploreItems: EXPLORE_PATH,
  exploreTablePattern: `${EXPLORE_PATH}/:table`,
  createItemPattern: `${EXPLORE_PATH}/:table/create-item`,
  editItemPattern: `${EXPLORE_PATH}/:table/edit-item`,
  duplicateItemPattern: `${EXPLORE_PATH}/:table/duplicate-item`,
  table: (tableName: string, tab?: TableTabId) =>
    tab && tab !== 'overview'
      ? `${tablePath(tableName)}?${TAB_PARAM}=${tab}`
      : tablePath(tableName),
  editCapacity: (tableName: string) => `${tablePath(tableName)}/edit-capacity`,
  editPitr: (tableName: string) => `${tablePath(tableName)}/edit-pitr`,
  manageEncryption: (tableName: string) => `${tablePath(tableName)}/manage-encryption`,
  updateTableClass: (tableName: string) => `${tablePath(tableName)}/update-table-class`,
  editWarmThroughput: (tableName: string) => `${tablePath(tableName)}/edit-warm-throughput`,
  editPolicy: (tableName: string) => `${tablePath(tableName)}/edit-policy`,
  createIndex: (tableName: string) => `${tablePath(tableName)}/create-index`,
  createVectorIndex: (tableName: string) => `${tablePath(tableName)}/create-vector-index`,
  createTrigger: (tableName: string) => `${tablePath(tableName)}/create-trigger`,
  restorePointInTime: (tableName: string) => `${tablePath(tableName)}/restore`,
  createBackup: (tableName?: string) => forTable(`${BACKUPS_PATH}/create`, tableName),
  restoreBackup: (backupArn: string) => `${byArn(BACKUPS_PATH, backupArn)}/restore`,
  exportTable: (tableName?: string) => forTable(`${EXPORTS_PATH}/create`, tableName),
  export: (exportArn: string) => byArn(EXPORTS_PATH, exportArn),
  import: (importArn: string) => byArn(IMPORTS_PATH, importArn),
  startBulkPut: (tableName?: string) => forTable(`${BULK_OPERATIONS_PATH}/create`, tableName),
  bulkOperation: (operationArn: string) => byArn(BULK_OPERATIONS_PATH, operationArn),
  exploreTable: explorePath,
  createItem: (tableName: string) => `${explorePath(tableName)}/create-item`,
  /** The item's key travels in the query string as DynamoDB JSON. */
  editItem: (tableName: string, key: Item) => withKey(`${explorePath(tableName)}/edit-item`, key),
  duplicateItem: (tableName: string, key: Item) =>
    withKey(`${explorePath(tableName)}/duplicate-item`, key),
};

export function readTableTab(searchParams: URLSearchParams): TableTabId {
  const tab = searchParams.get(TAB_PARAM);
  return TABLE_TAB_IDS.find((id) => id === tab) ?? 'overview';
}

/** The table a create page was opened for, or an empty string. */
export function readTableParam(searchParams: URLSearchParams): string {
  return searchParams.get(TABLE_PARAM) ?? '';
}

/** The key from an edit or duplicate URL, or null when it is missing or not an object. */
export function readItemKey(searchParams: URLSearchParams): Item | null {
  const rawKey = searchParams.get(KEY_PARAM);
  if (!rawKey) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(rawKey);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Item)
      : null;
  } catch {
    return null;
  }
}
