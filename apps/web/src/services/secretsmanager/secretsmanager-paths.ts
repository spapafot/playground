export const SECRETS_MANAGER_BASE_PATH = '/secretsmanager';

export const SECRET_TAB_SEARCH_PARAM = 'tab';
export type SecretTabId = 'overview' | 'rotation' | 'versions' | 'replication' | 'tags';
export const DEFAULT_SECRET_TAB: SecretTabId = 'overview';
export const SECRET_TAB_IDS: readonly SecretTabId[] = [
  'overview',
  'rotation',
  'versions',
  'replication',
  'tags',
];

// Secret names can hold "/", "+", "=" and "@", so each name is one URL-encoded path segment
function secretPath(name: string, tab?: SecretTabId): string {
  const path = `${SECRETS_MANAGER_BASE_PATH}/secret/${encodeURIComponent(name)}`;
  return tab && tab !== DEFAULT_SECRET_TAB ? `${path}?${SECRET_TAB_SEARCH_PARAM}=${tab}` : path;
}

export const secretsManagerPaths = {
  // The console's own paths
  secrets: `${SECRETS_MANAGER_BASE_PATH}/listsecrets`,
  storeSecret: `${SECRETS_MANAGER_BASE_PATH}/newsecret`,
  secretPattern: `${SECRETS_MANAGER_BASE_PATH}/secret/:name`,
  secret: secretPath,
};

/** The API path of one secret, addressed by name or ARN. */
export function secretApiPath(nameOrArn: string, suffix = ''): string {
  return `/secretsmanager/secrets/${encodeURIComponent(nameOrArn)}${suffix}`;
}
