import { isAsymmetricSpec, SYMMETRIC_KEY_SPEC } from './key-specs';
import type { KeyManager, KeySummary } from './kms-types';

export const KMS_BASE_PATH = '/kms';

// The console's own hash paths: #/kms/keys and #/kms/defaultKeys
const CUSTOMER_KEYS_PATH = `${KMS_BASE_PATH}/keys`;
const AWS_KEYS_PATH = `${KMS_BASE_PATH}/defaultKeys`;
export const KEY_TAB_SEARCH_PARAM = 'tab';

export type KeyTabId =
  | 'keyPolicy'
  | 'cryptographicConfiguration'
  | 'publicKey'
  | 'keyMaterial'
  | 'tags'
  | 'keyRotation'
  | 'aliases'
  | 'grants';
export const DEFAULT_KEY_TAB: KeyTabId = 'keyPolicy';

export const KEY_TAB_TITLES: Record<KeyTabId, string> = {
  keyPolicy: 'Key policy',
  cryptographicConfiguration: 'Cryptographic configuration',
  publicKey: 'Public key',
  keyMaterial: 'Key material',
  tags: 'Tags',
  keyRotation: 'Key rotation',
  aliases: 'Aliases',
  grants: 'Grants',
};

type KeyTabSubject = Pick<KeySummary, 'keyManager' | 'keySpec' | 'origin'>;

/**
 * The tabs of a key's page. An AWS managed key has the two captured on aws/sns. KMS rotates the
 * material of symmetric encryption keys only: an imported key rotates through its Key material
 * tab, and asymmetric keys have a public key instead.
 */
export function keyTabsFor(key: KeyTabSubject): readonly KeyTabId[] {
  if (key.keyManager === 'AWS') return ['keyPolicy', 'cryptographicConfiguration'];
  const isSymmetric = key.keySpec === SYMMETRIC_KEY_SPEC;
  const isAsymmetric = isAsymmetricSpec(key.keySpec);
  const isImported = key.origin === 'EXTERNAL';
  return [
    'keyPolicy',
    'cryptographicConfiguration',
    ...(isAsymmetric ? (['publicKey'] as const) : []),
    ...(isImported ? (['keyMaterial'] as const) : []),
    'tags',
    ...(isSymmetric && !isImported ? (['keyRotation'] as const) : []),
    'aliases',
    'grants',
  ];
}

function isKeyTabId(tab: string | null): tab is KeyTabId {
  return tab !== null && tab in KEY_TAB_TITLES;
}

/** The tab in the URL if the key page has it, otherwise the default. */
export function readKeyTab(searchParams: URLSearchParams, key: KeyTabSubject): KeyTabId {
  const tab = searchParams.get(KEY_TAB_SEARCH_PARAM);
  return keyTabsFor(key).find((id) => id === tab) ?? DEFAULT_KEY_TAB;
}

/**
 * The title of the tab in the URL, for the document title, which is built before the key loads;
 * the key page moves a URL with a tab the key does not have to the default tab.
 */
export function keyTabTitle(searchParams: URLSearchParams): string {
  const tab = searchParams.get(KEY_TAB_SEARCH_PARAM);
  return KEY_TAB_TITLES[isKeyTabId(tab) ? tab : DEFAULT_KEY_TAB];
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
