import type { PolicyKind } from './cloudfront-types';

export const CLOUDFRONT_BASE_PATH = '/cloudfront';

const DISTRIBUTIONS = `${CLOUDFRONT_BASE_PATH}/distributions`;
const FUNCTIONS = `${CLOUDFRONT_BASE_PATH}/functions`;
const POLICIES = `${CLOUDFRONT_BASE_PATH}/policies`;
const PUBLIC_KEYS = `${CLOUDFRONT_BASE_PATH}/public-keys`;
const KEY_GROUPS = `${CLOUDFRONT_BASE_PATH}/key-groups`;
const ORIGIN_ACCESS = `${CLOUDFRONT_BASE_PATH}/origin-access`;

/** The page of a distribution opens one of these with `?tab=`. */
export type DistributionTab =
  | 'general'
  | 'security'
  | 'origins'
  | 'behaviors'
  | 'errors'
  | 'invalidations'
  | 'logging'
  | 'tags';

/** The page of a function opens one of these with `?tab=`. */
export type FunctionTab = 'build' | 'test' | 'publish';

function distributionPath(id: string, part = ''): string {
  return `${DISTRIBUTIONS}/${encodeURIComponent(id)}${part}`;
}

function withQuery(path: string, name: string, value: string | null | undefined): string {
  return value ? `${path}?${name}=${encodeURIComponent(value)}` : path;
}

export const cloudFrontPaths = {
  distributions: DISTRIBUTIONS,
  createDistribution: `${DISTRIBUTIONS}/create`,
  distribution: (id: string, tab?: DistributionTab) => withQuery(distributionPath(id), 'tab', tab),
  editSettings: (id: string) => distributionPath(id, '/edit'),
  editProtections: (id: string) => distributionPath(id, '/security/edit'),
  editGeoRestriction: (id: string) => distributionPath(id, '/restrictions/edit'),
  createOrigin: (id: string) => distributionPath(id, '/origins/create'),
  // Names of origins and path patterns can have slashes, so they are no part of the path
  editOrigin: (id: string, originId: string) =>
    withQuery(distributionPath(id, '/origins/edit'), 'origin', originId),
  createOriginGroup: (id: string) => distributionPath(id, '/origin-groups/create'),
  editOriginGroup: (id: string, groupId: string) =>
    withQuery(distributionPath(id, '/origin-groups/edit'), 'group', groupId),
  createBehavior: (id: string) => distributionPath(id, '/behaviors/create'),
  /** Without a pattern, the default behavior. */
  editBehavior: (id: string, pathPattern: string | null) =>
    withQuery(distributionPath(id, '/behaviors/edit'), 'pattern', pathPattern),
  createErrorResponse: (id: string) => distributionPath(id, '/errors/create'),
  editErrorResponse: (id: string, errorCode: number) =>
    distributionPath(id, `/errors/${errorCode}/edit`),
  createInvalidation: (id: string, copiedId?: string) =>
    withQuery(distributionPath(id, '/invalidations/create'), 'copy', copiedId),
  invalidation: (id: string, invalidationId: string) =>
    distributionPath(id, `/invalidations/${encodeURIComponent(invalidationId)}`),
  createLogDelivery: (id: string) => distributionPath(id, '/logging/create'),
  editLogDelivery: (id: string, deliveryId: string) =>
    distributionPath(id, `/logging/${encodeURIComponent(deliveryId)}/edit`),
  legacyLogging: (id: string) => distributionPath(id, '/logging/legacy'),
  allPolicies: POLICIES,
  policies: (kind: PolicyKind = 'cache') => `${POLICIES}/${kind}`,
  createPolicy: (kind: PolicyKind) => `${POLICIES}/${kind}/create`,
  policy: (kind: PolicyKind, id: string) => `${POLICIES}/${kind}/${encodeURIComponent(id)}`,
  editPolicy: (kind: PolicyKind, id: string) =>
    `${POLICIES}/${kind}/${encodeURIComponent(id)}/edit`,
  functions: FUNCTIONS,
  createFunction: `${FUNCTIONS}/create`,
  // A segment of its own, because a function can have the name "create"
  function: (name: string, tab?: FunctionTab) =>
    withQuery(`${FUNCTIONS}/details/${encodeURIComponent(name)}`, 'tab', tab),
  publicKeys: PUBLIC_KEYS,
  createPublicKey: `${PUBLIC_KEYS}/create`,
  publicKey: (id: string) => `${PUBLIC_KEYS}/${encodeURIComponent(id)}`,
  keyGroups: KEY_GROUPS,
  createKeyGroup: `${KEY_GROUPS}/create`,
  keyGroup: (id: string) => `${KEY_GROUPS}/${encodeURIComponent(id)}`,
  editKeyGroup: (id: string) => `${KEY_GROUPS}/${encodeURIComponent(id)}/edit`,
  originAccess: ORIGIN_ACCESS,
  accessControl: (id: string) => `${ORIGIN_ACCESS}/${encodeURIComponent(id)}`,
};
