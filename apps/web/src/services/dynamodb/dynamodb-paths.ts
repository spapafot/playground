import type { Item } from './dynamodb-types';

export const DYNAMODB_BASE_PATH = '/dynamodb';

const TABLES_PATH = `${DYNAMODB_BASE_PATH}/tables`;
const EXPLORE_PATH = `${DYNAMODB_BASE_PATH}/explore`;
const KEY_PARAM = 'key';
const TAB_PARAM = 'tab';

export type TableTabId = 'overview' | 'indexes';

function tablePath(tableName: string): string {
  return `${TABLES_PATH}/${encodeURIComponent(tableName)}`;
}

function explorePath(tableName: string): string {
  return `${EXPLORE_PATH}/${encodeURIComponent(tableName)}`;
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
  exploreTable: explorePath,
  createItem: (tableName: string) => `${explorePath(tableName)}/create-item`,
  /** The item's key travels in the query string as DynamoDB JSON. */
  editItem: (tableName: string, key: Item) => withKey(`${explorePath(tableName)}/edit-item`, key),
  duplicateItem: (tableName: string, key: Item) =>
    withKey(`${explorePath(tableName)}/duplicate-item`, key),
};

export function readTableTab(searchParams: URLSearchParams): TableTabId {
  return searchParams.get(TAB_PARAM) === 'indexes' ? 'indexes' : 'overview';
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
