import type { KeyManager } from './kms-types';

export const KMS_BASE_PATH = '/kms';

// The console's own hash paths: #/kms/keys and #/kms/defaultKeys
const CUSTOMER_KEYS_PATH = `${KMS_BASE_PATH}/keys`;
const AWS_KEYS_PATH = `${KMS_BASE_PATH}/defaultKeys`;
export const KEY_TAB_SEARCH_PARAM = 'tab';

export type KeyTabId =
  'keyPolicy' | 'cryptographicConfiguration' | 'tags' | 'keyRotation' | 'aliases';
export const DEFAULT_KEY_TAB: KeyTabId = 'keyPolicy';

export const KEY_TAB_TITLES: Record<KeyTabId, string> = {
  keyPolicy: 'Key policy',
  cryptographicConfiguration: 'Cryptographic configuration',
  tags: 'Tags',
  keyRotation: 'Key rotation',
  aliases: 'Aliases',
};

/** The tabs of each key page: an AWS managed key has the two captured on aws/sns. */
export const KEY_TABS_BY_MANAGER: Record<KeyManager, readonly KeyTabId[]> = {
  AWS: ['keyPolicy', 'cryptographicConfiguration'],
  CUSTOMER: ['keyPolicy', 'cryptographicConfiguration', 'tags', 'keyRotation', 'aliases'],
};

/** The tab in the URL if the key page has it, otherwise the default. */
export function readKeyTab(searchParams: URLSearchParams, keyManager: KeyManager): KeyTabId {
  const tab = searchParams.get(KEY_TAB_SEARCH_PARAM);
  return KEY_TABS_BY_MANAGER[keyManager].find((id) => id === tab) ?? DEFAULT_KEY_TAB;
}

/** The manager whose list a key page route belongs to. */
export function keyManagerOfPath(pathname: string): KeyManager {
  return pathname.startsWith(`${AWS_KEYS_PATH}/`) ? 'AWS' : 'CUSTOMER';
}

function withTab(path: string, tab?: KeyTabId): string {
  return tab ? `${path}?${KEY_TAB_SEARCH_PARAM}=${tab}` : path;
}

export const kmsPaths = {
  customerKeys: CUSTOMER_KEYS_PATH,
  // "create" is not a key ID; register it before the :keyId route
  createKey: `${CUSTOMER_KEYS_PATH}/create`,
  customerKeyPattern: `${CUSTOMER_KEYS_PATH}/:keyId`,
  awsKeys: AWS_KEYS_PATH,
  awsKeyPattern: `${AWS_KEYS_PATH}/:keyId`,
  customerKey: (keyId: string, tab?: KeyTabId) =>
    withTab(`${CUSTOMER_KEYS_PATH}/${encodeURIComponent(keyId)}`, tab),
  awsKey: (keyId: string, tab?: KeyTabId) =>
    withTab(`${AWS_KEYS_PATH}/${encodeURIComponent(keyId)}`, tab),
  /** The key's page under the list its manager belongs to. */
  key: (keyId: string, keyManager: KeyManager, tab?: KeyTabId) =>
    keyManager === 'AWS' ? kmsPaths.awsKey(keyId, tab) : kmsPaths.customerKey(keyId, tab),
};
