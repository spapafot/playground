import { cognitoPaths } from '../cognito-paths';

const POOL_PATTERN = `${cognitoPaths.identityPools}/:identityPoolId`;
const PROVIDER_PATTERN = `${POOL_PATTERN}/providers/:providerKey`;

export const IDENTITY_POOL_TABS = {
  userAccess: 'user-access',
  identityBrowser: 'identity-browser',
  properties: 'identity-pool-properties',
} as const;

export type IdentityPoolTab = (typeof IDENTITY_POOL_TABS)[keyof typeof IDENTITY_POOL_TABS];

function poolPath(id: string): string {
  return `${cognitoPaths.identityPools}/${encodeURIComponent(id)}`;
}

/** A provider's key holds slashes and colons, so it is encoded as one segment. */
function providerPath(id: string, key: string): string {
  return `${poolPath(id)}/providers/${encodeURIComponent(key)}`;
}

export const identityPoolsPaths = {
  create: `${cognitoPaths.identityPools}/create`,
  poolPattern: POOL_PATTERN,
  editAuthenticatedAccessPattern: `${POOL_PATTERN}/authenticated-access/edit`,
  editGuestAccessPattern: `${POOL_PATTERN}/guest-access/edit`,
  addProviderPattern: `${POOL_PATTERN}/providers/add`,
  providerPattern: PROVIDER_PATTERN,
  editRoleSettingsPattern: `${PROVIDER_PATTERN}/role-settings/edit`,
  editAttributesPattern: `${PROVIDER_PATTERN}/attributes/edit`,
  identityPattern: `${POOL_PATTERN}/identities/:identityId`,

  /** The User access tab is the first one, so it needs no search parameter. */
  pool: (id: string, tab: IdentityPoolTab = IDENTITY_POOL_TABS.userAccess) =>
    tab === IDENTITY_POOL_TABS.userAccess ? poolPath(id) : `${poolPath(id)}?tab=${tab}`,
  editAuthenticatedAccess: (id: string) => `${poolPath(id)}/authenticated-access/edit`,
  editGuestAccess: (id: string) => `${poolPath(id)}/guest-access/edit`,
  addProvider: (id: string) => `${poolPath(id)}/providers/add`,
  provider: providerPath,
  editRoleSettings: (id: string, key: string) => `${providerPath(id, key)}/role-settings/edit`,
  editAttributes: (id: string, key: string) => `${providerPath(id, key)}/attributes/edit`,
  identity: (id: string, identityId: string) =>
    `${poolPath(id)}/identities/${encodeURIComponent(identityId)}`,
};
