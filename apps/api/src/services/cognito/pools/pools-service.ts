import {
  type CognitoIdentityProviderClient,
  CreateResourceServerCommand,
  CreateUserPoolClientCommand,
  CreateUserPoolCommand,
  CreateUserPoolDomainCommand,
  DeleteUserPoolCommand,
  DeleteUserPoolDomainCommand,
  GetProvisionedLimitCommand,
  ListTagsForResourceCommand,
  paginateListUserPools,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { diffTags } from '../../shared/tags.js';
import { getUserPoolArn } from '../user-pool-arn.js';
import type { DeletionProtection, UserPoolSummary, UserPoolTier } from '../user-pool-mappers.js';
import { toUserPoolSummary } from '../user-pool-mappers.js';
import { updateUserPool } from '../user-pool-update.js';
import {
  isMachineToMachine,
  type SetupInput,
  type SetupNames,
  toCreateClientInput,
  toCreateDomainInput,
  toCreateResourceServerInput,
  toCreateUserPoolInput,
} from './pool-setup.js';

/** ListUserPools takes at most 60 per page. */
const LIST_PAGE_SIZE = 60;

/** The API categories the emulator answers GetProvisionedLimit for (release 1.0.533). */
export const PROVISIONED_LIMIT_CATEGORIES = [
  'UserAuthentication',
  'UserCreation',
  'UserFederation',
  'UserAccountRecovery',
  'UserRead',
  'UserUpdate',
  'UserResourceRead',
] as const;
export type ProvisionedLimitCategory = (typeof PROVISIONED_LIMIT_CATEGORIES)[number];

/** Requests per second; null when the emulator leaves a value out. */
export interface ProvisionedLimit {
  category: ProvisionedLimitCategory;
  provisionedLimitValue: number | null;
  freeLimitValue: number | null;
}

export interface SetupResult {
  userPool: { id: string; name: string };
  appClient: { clientId: string; clientName: string };
}

export async function listUserPools(
  client: CognitoIdentityProviderClient,
): Promise<UserPoolSummary[]> {
  const pools: UserPoolSummary[] = [];
  const pages = paginateListUserPools(
    { client, pageSize: LIST_PAGE_SIZE },
    { MaxResults: LIST_PAGE_SIZE },
  );
  for await (const page of pages) {
    pools.push(...(page.UserPools ?? []).map(toUserPoolSummary));
  }
  return pools;
}

export async function renameUserPool(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  name: string,
): Promise<void> {
  await updateUserPool(client, userPoolId, { PoolName: name });
}

/** The emulator refuses a plan that lacks a feature the pool uses (FeatureUnavailableInTier). */
export async function setFeaturePlan(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  tier: Exclude<UserPoolTier, 'LITE'>,
): Promise<void> {
  await updateUserPool(client, userPoolId, { UserPoolTier: tier });
}

export async function setDeletionProtection(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  deletionProtection: DeletionProtection,
): Promise<void> {
  await updateUserPool(client, userPoolId, { DeletionProtection: deletionProtection });
}

export async function getProvisionedLimit(
  client: CognitoIdentityProviderClient,
  category: ProvisionedLimitCategory,
): Promise<ProvisionedLimit> {
  const { Limit } = await client.send(
    new GetProvisionedLimitCommand({
      LimitDefinition: { LimitClass: 'API_CATEGORY', Attributes: { Category: category } },
    }),
  );
  return {
    category,
    provisionedLimitValue: Limit?.ProvisionedLimitValue ?? null,
    freeLimitValue: Limit?.FreeLimitValue ?? null,
  };
}

async function listTagsOfArn(
  client: CognitoIdentityProviderClient,
  arn: string,
): Promise<Record<string, string>> {
  const { Tags } = await client.send(new ListTagsForResourceCommand({ ResourceArn: arn }));
  return Tags ?? {};
}

export async function listUserPoolTags(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<Record<string, string>> {
  return listTagsOfArn(client, await getUserPoolArn(client, userPoolId));
}

/** Saves the tags of a form, see diffTags. New tags go first: those are the ones refused. */
export async function setUserPoolTags(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  tags: Record<string, string>,
  loaded?: Record<string, string>,
): Promise<void> {
  const arn = await getUserPoolArn(client, userPoolId);
  const { removedKeys, changedTags } = diffTags(await listTagsOfArn(client, arn), tags, loaded);
  if (Object.keys(changedTags).length > 0) {
    await client.send(new TagResourceCommand({ ResourceArn: arn, Tags: changedTags }));
  }
  if (removedKeys.length > 0) {
    await client.send(new UntagResourceCommand({ ResourceArn: arn, TagKeys: removedKeys }));
  }
}

async function createPoolResources(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  input: SetupInput,
  names: SetupNames,
): Promise<SetupResult['appClient']> {
  await client.send(
    new CreateUserPoolDomainCommand(toCreateDomainInput(userPoolId, names.domainPrefix)),
  );
  // client_credentials needs a resource server scope, so it exists before the client
  if (isMachineToMachine(input)) {
    await client.send(
      new CreateResourceServerCommand(
        toCreateResourceServerInput(userPoolId, input.applicationName),
      ),
    );
  }
  const { UserPoolClient } = await client.send(
    new CreateUserPoolClientCommand(toCreateClientInput(userPoolId, input)),
  );
  if (!UserPoolClient?.ClientId) throw new Error('CreateUserPoolClient returned no client.');
  return {
    clientId: UserPoolClient.ClientId,
    clientName: UserPoolClient.ClientName ?? input.applicationName,
  };
}

/** Its domain goes first: Cognito refuses to delete a pool that has one. */
async function deleteNewPool(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  domainPrefix: string,
): Promise<void> {
  await client
    .send(new DeleteUserPoolDomainCommand({ UserPoolId: userPoolId, Domain: domainPrefix }))
    // The step that failed can be the one that creates the domain
    .catch(() => undefined);
  await client.send(new DeleteUserPoolCommand({ UserPoolId: userPoolId }));
}

/**
 * "Set up resources for your application": a user pool, its prefix domain with managed login,
 * and the app client (with a resource server for machine-to-machine). When a later step fails
 * the pool is deleted again, which takes its resource server with it, so a failed wizard leaves
 * nothing behind.
 */
export async function setUpApplication(
  client: CognitoIdentityProviderClient,
  input: SetupInput,
  names: SetupNames,
): Promise<SetupResult> {
  const leftoverText = `The new user pool "${names.poolName}" could not be deleted again.`;
  return withReportedRollback(leftoverText, async (onFailure) => {
    const { UserPool } = await client.send(
      new CreateUserPoolCommand(toCreateUserPoolInput(input, names.poolName)),
    );
    const userPoolId = UserPool?.Id;
    if (!userPoolId) throw new Error('CreateUserPool returned no pool ID.');
    onFailure(() => deleteNewPool(client, userPoolId, names.domainPrefix));
    const appClient = await createPoolResources(client, userPoolId, input, names);
    return { userPool: { id: userPoolId, name: UserPool.Name ?? names.poolName }, appClient };
  });
}
