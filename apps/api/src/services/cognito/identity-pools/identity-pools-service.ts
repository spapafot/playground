import {
  type CognitoIdentityClient,
  CreateIdentityPoolCommand,
  DeleteIdentityPoolCommand,
  DescribeIdentityPoolCommand,
  GetIdentityPoolRolesCommand,
  GetPrincipalTagAttributeMapCommand,
  type IdentityPool,
  paginateListIdentityPools,
  ResourceNotFoundException,
  SetIdentityPoolRolesCommand,
  SetPrincipalTagAttributeMapCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateIdentityPoolCommand,
} from '@aws-sdk/client-cognito-identity';
import type { IAMClient } from '@aws-sdk/client-iam';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { diffTags } from '../../shared/tags.js';
import {
  AUTHENTICATED_ROLE,
  type ClaimMapping,
  claimMappingNames,
  configuredRoleMappings,
  type ConnectedProvider,
  findRoleMapping,
  type IdentityPoolDetail,
  type PoolProviderMembers,
  type ProviderDetails,
  providerKey,
  type RoleMapping,
  roleMappingNames,
  type SdkRoleMappings,
  SOCIAL_PROVIDER_DOMAINS,
  toProviderDetails,
  toSdkRoleMapping,
  toTwitterAppId,
  toUpdateIdentityPoolInput,
  UNAUTHENTICATED_ROLE,
  withoutProvider,
  withProvider,
} from './identity-pool-model.js';
import {
  createDefaultRole,
  deleteDefaultRole,
  type IdentityType,
  type RoleChoice,
} from './identity-pool-roles.js';

/** ListIdentityPools takes at most 60 per page. */
const LIST_PAGE_SIZE = 60;
const IDENTITY_POOL_ARN_PREFIX = 'arn:aws:cognito-identity:us-east-1:000000000000:identitypool/';
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_BAD_REQUEST = 400;
const CLEAN_UP_TEXT = 'Delete it before you try again.';
const INACTIVE: ClaimMapping = { mode: 'inactive', tags: {} };

export interface IdentityPoolClients {
  identity: CognitoIdentityClient;
  iam: IAMClient;
}

export interface IdentityPoolSummary {
  id: string;
  name: string;
}

/** A provider as a form sends it. Only Twitter has a secret next to its app ID. */
export type ProviderInput = ProviderDetails & {
  consumerSecret?: string;
  roleMapping?: RoleMapping | null;
  claimMapping?: ClaimMapping;
};

export interface CreateIdentityPoolInput {
  name: string;
  allowUnauthenticatedIdentities: boolean;
  allowClassicFlow: boolean;
  authenticatedRole?: RoleChoice;
  unauthenticatedRole?: RoleChoice;
  providers: ProviderInput[];
  tags: Record<string, string>;
}

export interface IdentityPoolChanges {
  name?: string;
  allowClassicFlow?: boolean;
}

export interface GuestAccessInput {
  /** Left out, guest access stays on or off, also when that was changed elsewhere. */
  active?: boolean;
  /** The guest role from now on; the current one stays without it. */
  role?: RoleChoice;
  /** The stored role that the form offered to guests, null for none. */
  loadedRoleArn?: string | null;
}

interface PoolRoles {
  roles: Record<string, string>;
  mappings: SdkRoleMappings;
}

function requestError(name: string, message: string, httpStatusCode: number): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

export function identityPoolArn(identityPoolId: string): string {
  return `${IDENTITY_POOL_ARN_PREFIX}${identityPoolId}`;
}

export async function listIdentityPools(
  client: CognitoIdentityClient,
): Promise<IdentityPoolSummary[]> {
  const pools: IdentityPoolSummary[] = [];
  const pages = paginateListIdentityPools(
    { client, pageSize: LIST_PAGE_SIZE },
    { MaxResults: LIST_PAGE_SIZE },
  );
  for await (const page of pages) {
    for (const pool of page.IdentityPools ?? []) {
      pools.push({ id: pool.IdentityPoolId ?? '', name: pool.IdentityPoolName ?? '' });
    }
  }
  return pools;
}

function describePool(
  client: CognitoIdentityClient,
  identityPoolId: string,
): Promise<IdentityPool> {
  return client.send(new DescribeIdentityPoolCommand({ IdentityPoolId: identityPoolId }));
}

async function readRoles(client: CognitoIdentityClient, pool: IdentityPool): Promise<PoolRoles> {
  const { Roles, RoleMappings } = await client.send(
    new GetIdentityPoolRolesCommand({ IdentityPoolId: pool.IdentityPoolId }),
  );
  return {
    roles: Roles ?? {},
    mappings: configuredRoleMappings(RoleMappings, toProviderDetails(pool)),
  };
}

/** SetIdentityPoolRoles replaces the roles and all mappings, so both always go out together. */
async function writeRoles(
  client: CognitoIdentityClient,
  identityPoolId: string,
  { roles, mappings }: PoolRoles,
): Promise<void> {
  await client.send(
    new SetIdentityPoolRolesCommand({
      IdentityPoolId: identityPoolId,
      Roles: roles,
      RoleMappings: mappings,
    }),
  );
}

async function readClaimMapping(
  client: CognitoIdentityClient,
  identityPoolId: string,
  details: ProviderDetails,
): Promise<ClaimMapping> {
  for (const name of claimMappingNames(details)) {
    try {
      const { UseDefaults, PrincipalTags = {} } = await client.send(
        new GetPrincipalTagAttributeMapCommand({
          IdentityPoolId: identityPoolId,
          IdentityProviderName: name,
        }),
      );
      if (UseDefaults) return { mode: 'default', tags: PrincipalTags };
      if (Object.keys(PrincipalTags).length > 0) return { mode: 'custom', tags: PrincipalTags };
    } catch (error) {
      // The answer for a provider that never had a mapping
      if (!(error instanceof ResourceNotFoundException)) throw error;
    }
  }
  return INACTIVE;
}

/** A mapping without tags is how a mapping is switched off: there is no call that deletes one. */
async function writeClaimMapping(
  client: CognitoIdentityClient,
  identityPoolId: string,
  details: ProviderDetails,
  mapping: ClaimMapping,
): Promise<void> {
  const [name, ...otherNames] = claimMappingNames(details);
  if (name === undefined) return;
  const write = (providerName: string, { mode, tags }: ClaimMapping) =>
    client.send(
      new SetPrincipalTagAttributeMapCommand({
        IdentityPoolId: identityPoolId,
        IdentityProviderName: providerName,
        UseDefaults: mode === 'default',
        PrincipalTags: mode === 'custom' ? tags : {},
      }),
    );
  await write(name, mapping);
  for (const otherName of otherNames) await write(otherName, INACTIVE);
}

export async function getIdentityPool(
  client: CognitoIdentityClient,
  identityPoolId: string,
): Promise<IdentityPoolDetail> {
  const pool = await describePool(client, identityPoolId);
  const { roles, mappings } = await readRoles(client, pool);
  const providers = await Promise.all(
    toProviderDetails(pool).map(async (details): Promise<ConnectedProvider> => ({
      ...details,
      key: providerKey(details),
      roleMapping: findRoleMapping(mappings, details),
      claimMapping: await readClaimMapping(client, identityPoolId, details),
    })),
  );
  return {
    id: identityPoolId,
    name: pool.IdentityPoolName ?? '',
    arn: identityPoolArn(identityPoolId),
    allowUnauthenticatedIdentities: pool.AllowUnauthenticatedIdentities ?? false,
    allowClassicFlow: pool.AllowClassicFlow ?? false,
    authenticatedRoleArn: roles[AUTHENTICATED_ROLE] ?? null,
    unauthenticatedRoleArn: roles[UNAUTHENTICATED_ROLE] ?? null,
    providers,
    tags: pool.IdentityPoolTags ?? {},
  };
}

/** The details that go to AWS: Twitter's app ID holds its secret as well. */
function toStoredDetails(input: ProviderInput, storedTwitterAppId?: string): ProviderDetails {
  return input.kind === 'twitter'
    ? {
        kind: 'twitter',
        appId: toTwitterAppId(input.appId, input.consumerSecret, storedTwitterAppId),
      }
    : input;
}

function withRoleMapping(
  mappings: SdkRoleMappings,
  details: ProviderDetails,
  mapping: RoleMapping | null,
): SdkRoleMappings {
  const names = roleMappingNames(details);
  const others = Object.fromEntries(
    Object.entries(mappings).filter(([name]) => !names.includes(name)),
  );
  const [name] = names;
  return mapping && name !== undefined ? { ...others, [name]: toSdkRoleMapping(mapping) } : others;
}

type OnFailure = (undo: () => Promise<unknown>, leftover?: string) => void;

/** The ARN of the chosen role. A role made here is deleted again when a later step fails. */
async function resolveRole(
  iam: IAMClient,
  choice: RoleChoice,
  identityPoolId: string,
  identityType: IdentityType,
  onFailure: OnFailure,
): Promise<string> {
  if (choice.mode === 'existing') return choice.roleArn;
  const arn = await createDefaultRole(iam, choice.roleName, identityPoolId, identityType);
  onFailure(
    () => deleteDefaultRole(iam, choice.roleName),
    `The IAM role ${choice.roleName} still exists.`,
  );
  return arn;
}

export async function createIdentityPool(
  { identity, iam }: IdentityPoolClients,
  input: CreateIdentityPoolInput,
): Promise<IdentityPoolSummary> {
  const providers = input.providers.map((provider) => toStoredDetails(provider));
  const members = providers.reduce<PoolProviderMembers>(withProvider, {});
  return withReportedRollback(CLEAN_UP_TEXT, async (onFailure) => {
    const pool = await identity.send(
      new CreateIdentityPoolCommand({
        ...members,
        IdentityPoolName: input.name,
        AllowUnauthenticatedIdentities: input.allowUnauthenticatedIdentities,
        AllowClassicFlow: input.allowClassicFlow,
        IdentityPoolTags: input.tags,
      }),
    );
    const identityPoolId = pool.IdentityPoolId;
    if (!identityPoolId) throw new Error('CreateIdentityPool returned no identity pool ID.');
    onFailure(
      () => deleteIdentityPool(identity, identityPoolId),
      `The identity pool ${identityPoolId} still exists.`,
    );

    const roles: Record<string, string> = {};
    if (input.authenticatedRole) {
      roles[AUTHENTICATED_ROLE] = await resolveRole(
        iam,
        input.authenticatedRole,
        identityPoolId,
        AUTHENTICATED_ROLE,
        onFailure,
      );
    }
    if (input.unauthenticatedRole) {
      roles[UNAUTHENTICATED_ROLE] = await resolveRole(
        iam,
        input.unauthenticatedRole,
        identityPoolId,
        UNAUTHENTICATED_ROLE,
        onFailure,
      );
    }
    const mappings = input.providers.reduce<SdkRoleMappings>(
      (all, provider) => withRoleMapping(all, provider, provider.roleMapping ?? null),
      {},
    );
    if (Object.keys(roles).length > 0 || Object.keys(mappings).length > 0) {
      await writeRoles(identity, identityPoolId, { roles, mappings });
    }
    for (const provider of input.providers) {
      if (provider.claimMapping && provider.claimMapping.mode !== 'inactive') {
        await writeClaimMapping(identity, identityPoolId, provider, provider.claimMapping);
      }
    }
    return { id: identityPoolId, name: pool.IdentityPoolName ?? input.name };
  });
}

/** Its IAM roles stay, as in AWS: other pools can use them. */
export async function deleteIdentityPool(
  client: CognitoIdentityClient,
  identityPoolId: string,
): Promise<void> {
  await client.send(new DeleteIdentityPoolCommand({ IdentityPoolId: identityPoolId }));
}

export async function updateIdentityPool(
  client: CognitoIdentityClient,
  identityPoolId: string,
  changes: IdentityPoolChanges,
): Promise<void> {
  const current = toUpdateIdentityPoolInput(await describePool(client, identityPoolId));
  await client.send(
    new UpdateIdentityPoolCommand({
      ...current,
      IdentityPoolName: changes.name ?? current.IdentityPoolName,
      AllowClassicFlow: changes.allowClassicFlow ?? current.AllowClassicFlow,
    }),
  );
}

export async function setAuthenticatedRole(
  { identity, iam }: IdentityPoolClients,
  identityPoolId: string,
  role: RoleChoice,
): Promise<void> {
  const current = await readRoles(identity, await describePool(identity, identityPoolId));
  await withReportedRollback(CLEAN_UP_TEXT, async (onFailure) => {
    const roleArn = await resolveRole(iam, role, identityPoolId, AUTHENTICATED_ROLE, onFailure);
    await writeRoles(identity, identityPoolId, {
      ...current,
      roles: { ...current.roles, [AUTHENTICATED_ROLE]: roleArn },
    });
  });
}

/** Guest access and the role of guests. The role stays stored when guest access is turned off. */
export async function setGuestAccess(
  { identity, iam }: IdentityPoolClients,
  identityPoolId: string,
  { active, role, loadedRoleArn }: GuestAccessInput,
): Promise<void> {
  const pool = await describePool(identity, identityPoolId);
  const current = await readRoles(identity, pool);
  assertLoadedState(
    'The guest role of this identity pool',
    loadedRoleArn,
    current.roles[UNAUTHENTICATED_ROLE] ?? null,
  );
  await withReportedRollback('Check the guest access of the identity pool.', async (onFailure) => {
    if (role) {
      const roleArn = await resolveRole(iam, role, identityPoolId, UNAUTHENTICATED_ROLE, onFailure);
      await writeRoles(identity, identityPoolId, {
        ...current,
        roles: { ...current.roles, [UNAUTHENTICATED_ROLE]: roleArn },
      });
      onFailure(
        () => writeRoles(identity, identityPoolId, current),
        'The guest role of the identity pool was changed.',
      );
    }
    if (active === undefined || pool.AllowUnauthenticatedIdentities === active) return;
    await identity.send(
      new UpdateIdentityPoolCommand({
        ...toUpdateIdentityPoolInput(pool),
        AllowUnauthenticatedIdentities: active,
      }),
    );
  });
}

export async function setIdentityPoolTags(
  client: CognitoIdentityClient,
  identityPoolId: string,
  tags: Record<string, string>,
  loaded?: Record<string, string>,
): Promise<void> {
  const { IdentityPoolTags: current = {} } = await describePool(client, identityPoolId);
  const { removedKeys, changedTags } = diffTags(current, tags, loaded);
  const resourceArn = identityPoolArn(identityPoolId);
  if (Object.keys(changedTags).length > 0) {
    await client.send(new TagResourceCommand({ ResourceArn: resourceArn, Tags: changedTags }));
  }
  if (removedKeys.length > 0) {
    await client.send(new UntagResourceCommand({ ResourceArn: resourceArn, TagKeys: removedKeys }));
  }
}

function findProvider(pool: IdentityPool, key: string): ProviderDetails {
  const details = toProviderDetails(pool).find((provider) => providerKey(provider) === key);
  if (!details) {
    throw requestError(
      'ResourceNotFoundException',
      `The identity pool has no identity provider ${key}.`,
      HTTP_NOT_FOUND,
    );
  }
  return details;
}

/** A custom developer provider has a name and nothing else: AWS refuses mappings for it. */
function findProviderWithMappings(pool: IdentityPool, key: string): ProviderDetails {
  const details = findProvider(pool, key);
  if (details.kind === 'developer') {
    throw requestError(
      'InvalidParameterException',
      'A custom developer provider has no role settings and no attributes for access control.',
      HTTP_BAD_REQUEST,
    );
  }
  return details;
}

/** The app clients of one user pool share the claim mapping, so it goes with the last of them. */
function hasSharedClaimMapping(pool: IdentityPool, details: ProviderDetails): boolean {
  return (
    details.kind === 'cognito' &&
    toProviderDetails(pool).some(
      (provider) =>
        provider.kind === 'cognito' &&
        provider.userPoolId === details.userPoolId &&
        provider.clientId !== details.clientId,
    )
  );
}

export async function addProvider(
  client: CognitoIdentityClient,
  identityPoolId: string,
  input: ProviderInput,
): Promise<string> {
  const pool = await describePool(client, identityPoolId);
  const key = providerKey(input);
  if (toProviderDetails(pool).some((provider) => providerKey(provider) === key)) {
    throw requestError(
      'ResourceConflictException',
      'The identity pool already has this identity provider.',
      HTTP_CONFLICT,
    );
  }
  const before = toUpdateIdentityPoolInput(pool);
  if (input.kind === 'developer') {
    await client.send(new UpdateIdentityPoolCommand({ ...before, ...withProvider(before, input) }));
    return key;
  }
  // Read before the provider is added, so a mapping that an earlier one left behind is dropped
  const roles = await readRoles(client, pool);
  const claimMapping = input.claimMapping ?? INACTIVE;
  // The app clients of one user pool share the mapping: no mapping for this one must not end it
  const keepsClaimMapping =
    claimMapping.mode === 'inactive' &&
    (hasSharedClaimMapping(pool, input) ||
      (await readClaimMapping(client, identityPoolId, input)).mode === 'inactive');
  await withReportedRollback('The identity provider was added.', async (onFailure) => {
    await client.send(
      new UpdateIdentityPoolCommand({ ...before, ...withProvider(before, toStoredDetails(input)) }),
    );
    onFailure(() => client.send(new UpdateIdentityPoolCommand(before)));
    await writeRoles(client, identityPoolId, {
      ...roles,
      mappings: withRoleMapping(roles.mappings, input, input.roleMapping ?? null),
    });
    onFailure(() => writeRoles(client, identityPoolId, roles));
    if (!keepsClaimMapping) await writeClaimMapping(client, identityPoolId, input, claimMapping);
  });
  return key;
}

/** The app ID of a social provider. The other providers are what they name, so they have none. */
export async function updateProviderAppId(
  client: CognitoIdentityClient,
  identityPoolId: string,
  key: string,
  changes: { appId?: string; consumerSecret?: string; loadedAppId?: string },
): Promise<void> {
  const pool = await describePool(client, identityPoolId);
  const details = findProvider(pool, key);
  if (!('appId' in details)) {
    throw requestError(
      'InvalidParameterException',
      'The details of this identity provider cannot be changed.',
      HTTP_BAD_REQUEST,
    );
  }
  // Twitter's secret belongs to its app ID, so one of them cannot go with a new other half
  assertLoadedState('The app ID of this identity provider', changes.loadedAppId, details.appId);
  const isNewTwitterKey =
    details.kind === 'twitter' && changes.appId !== undefined && changes.appId !== details.appId;
  if (isNewTwitterKey && !changes.consumerSecret) {
    throw requestError(
      'InvalidParameterException',
      'A new consumer key needs its own consumer secret.',
      HTTP_BAD_REQUEST,
    );
  }
  const changed = toStoredDetails(
    { ...details, appId: changes.appId ?? details.appId, consumerSecret: changes.consumerSecret },
    pool.SupportedLoginProviders?.[SOCIAL_PROVIDER_DOMAINS.twitter],
  );
  const current = toUpdateIdentityPoolInput(pool);
  await client.send(
    new UpdateIdentityPoolCommand({ ...current, ...withProvider(current, changed) }),
  );
}

export async function setProviderRoleMapping(
  client: CognitoIdentityClient,
  identityPoolId: string,
  key: string,
  mapping: RoleMapping | null,
  /** The mapping that the form was opened with. */
  loaded?: unknown,
): Promise<void> {
  const pool = await describePool(client, identityPoolId);
  const details = findProviderWithMappings(pool, key);
  const current = await readRoles(client, pool);
  assertLoadedState(
    'The role settings of this identity provider',
    loaded,
    findRoleMapping(current.mappings, details),
  );
  await writeRoles(client, identityPoolId, {
    ...current,
    mappings: withRoleMapping(current.mappings, details, mapping),
  });
}

export async function setProviderClaimMapping(
  client: CognitoIdentityClient,
  identityPoolId: string,
  key: string,
  mapping: ClaimMapping,
  loaded?: unknown,
): Promise<void> {
  const details = findProviderWithMappings(await describePool(client, identityPoolId), key);
  assertLoadedState(
    'The attributes for access control of this identity provider',
    loaded,
    await readClaimMapping(client, identityPoolId, details),
  );
  await writeClaimMapping(client, identityPoolId, details, mapping);
}

/**
 * Removes the provider with its mappings. UpdateIdentityPool alone would leave them behind, and
 * every later SetIdentityPoolRoles that sends one of them back is refused (probed).
 */
export async function deleteProvider(
  client: CognitoIdentityClient,
  identityPoolId: string,
  key: string,
): Promise<void> {
  const pool = await describePool(client, identityPoolId);
  const details = findProvider(pool, key);
  if (details.kind === 'developer') {
    throw requestError(
      'InvalidParameterException',
      'A custom developer provider cannot be removed from an identity pool.',
      HTTP_BAD_REQUEST,
    );
  }
  const roles = await readRoles(client, pool);
  const claimMapping = await readClaimMapping(client, identityPoolId, details);
  const current = toUpdateIdentityPoolInput(pool);
  await withReportedRollback('The mappings of the provider were removed.', async (onFailure) => {
    await writeRoles(client, identityPoolId, {
      ...roles,
      mappings: withRoleMapping(roles.mappings, details, null),
    });
    onFailure(() => writeRoles(client, identityPoolId, roles));
    if (claimMapping.mode !== 'inactive' && !hasSharedClaimMapping(pool, details)) {
      await writeClaimMapping(client, identityPoolId, details, INACTIVE);
      onFailure(() => writeClaimMapping(client, identityPoolId, details, claimMapping));
    }
    await client.send(
      new UpdateIdentityPoolCommand({ ...current, ...withoutProvider(current, details) }),
    );
  });
}
