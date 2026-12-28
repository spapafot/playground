import { ApiError } from '../../../../api/client';
import { tokenIssuer } from '../../../cognito/applications/login-urls';
import { getUserPool } from '../../../cognito/cognito-queries';
import { poolsApi } from '../../../cognito/pools/pools-api';
import type { SetUpApplicationResult } from '../../../cognito/pools/pools-types';
import type { AuthorizerInput } from '../../components/jwt-authorizer';
import { isRefusal } from '../../components/service-role';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Another program calls an agent, so the client gets its tokens with a secret and no user. */
async function createUserPool(agentName: string): Promise<SetUpApplicationResult> {
  try {
    return await poolsApi.setUpApplication({
      applicationType: 'machine-to-machine',
      applicationName: agentName,
      signInIdentifiers: [],
      selfRegistration: false,
      requiredAttributes: [],
    });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const { status, code, message } = error;
    throw new ApiError(status, code, `Failed to create the user pool: ${message}`);
  }
}

function toAuthorizer({ userPool, appClient }: SetUpApplicationResult): AuthorizerInput {
  const issuer = tokenIssuer({ id: userPool.id, issuerType: 'ORIGINAL' });
  return {
    type: 'CUSTOM_JWT',
    discoveryUrl: `${issuer}/.well-known/openid-configuration`,
    allowedAudiences: [],
    allowedClients: [appClient.clientId],
    allowedScopes: [],
    allowedGateways: [],
    customClaims: [],
    advertisedScopeMapping: {},
  };
}

/** Nothing when the pool is gone, otherwise what stayed. */
async function deleteUnusedPool(
  { id, name }: SetUpApplicationResult['userPool'],
  saveError: ApiError,
): Promise<string | null> {
  if (!isRefusal(saveError)) {
    return `The new user pool ${name} was kept, because the save may have gone through. If no agent uses the pool, delete it in Cognito.`;
  }
  try {
    const { domain } = await getUserPool(id);
    await poolsApi.deleteUserPool(id, domain ? [domain] : []);
    return null;
  } catch (error) {
    return `The new user pool ${name} could not be deleted again: ${messageOf(error)}`;
  }
}

/**
 * "Quick create configurations with Cognito": runs `save` with a new user pool as the identity
 * provider, and deletes the pool again when the save is refused.
 */
export async function saveWithNewUserPool<Result>(
  agentName: string,
  save: (authorizer: AuthorizerInput) => Promise<Result>,
): Promise<Result> {
  const created = await createUserPool(agentName);
  try {
    return await save(toAuthorizer(created));
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const leftover = await deleteUnusedPool(created.userPool, error);
    if (!leftover) throw error;
    throw new ApiError(error.status, error.code, `${error.message} ${leftover}`);
  }
}
