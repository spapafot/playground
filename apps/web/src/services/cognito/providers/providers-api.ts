import { request } from '../../../api/client';
import { userPoolApiPath } from '../cognito-queries';
import type {
  IdentityProviderChanges,
  IdentityProviderDetail,
  IdentityProviderInput,
  IdentityProviderSummary,
  LambdaFunctionOption,
  LambdaTriggerAttachment,
  LambdaTriggerName,
} from './providers-types';

function providersPath(poolId: string): string {
  return `${userPoolApiPath(poolId)}/identity-providers`;
}

/** Names can hold a slash ("my/oidc"), so they are encoded as one path segment. */
function providerPath(poolId: string, providerName: string): string {
  return `${providersPath(poolId)}/${encodeURIComponent(providerName)}`;
}

function triggerPath(poolId: string, trigger: LambdaTriggerName): string {
  return `${userPoolApiPath(poolId)}/lambda-triggers/${trigger}`;
}

export const providersApi = {
  listIdentityProviders: async (poolId: string): Promise<IdentityProviderSummary[]> =>
    (await request<{ identityProviders: IdentityProviderSummary[] }>(providersPath(poolId)))
      .identityProviders,

  getIdentityProvider: async (
    poolId: string,
    providerName: string,
  ): Promise<IdentityProviderDetail> =>
    (
      await request<{ identityProvider: IdentityProviderDetail }>(
        providerPath(poolId, providerName),
      )
    ).identityProvider,

  createIdentityProvider: async (
    poolId: string,
    input: IdentityProviderInput,
  ): Promise<IdentityProviderDetail> =>
    (
      await request<{ identityProvider: IdentityProviderDetail }>(providersPath(poolId), {
        method: 'POST',
        body: input,
      })
    ).identityProvider,

  updateIdentityProvider: async (
    poolId: string,
    providerName: string,
    changes: IdentityProviderChanges,
  ): Promise<IdentityProviderDetail> =>
    (
      await request<{ identityProvider: IdentityProviderDetail }>(
        providerPath(poolId, providerName),
        { method: 'PUT', body: changes },
      )
    ).identityProvider,

  deleteIdentityProvider: (poolId: string, providerName: string): Promise<void> =>
    request<void>(providerPath(poolId, providerName), { method: 'DELETE' }),

  getSigningCertificate: async (poolId: string): Promise<string> =>
    (await request<{ certificate: string }>(`${userPoolApiPath(poolId)}/signing-certificate`))
      .certificate,

  setLambdaTrigger: (
    poolId: string,
    trigger: LambdaTriggerName,
    attachment: LambdaTriggerAttachment,
  ): Promise<void> =>
    request<void>(triggerPath(poolId, trigger), { method: 'PUT', body: attachment }),

  removeLambdaTrigger: (poolId: string, trigger: LambdaTriggerName): Promise<void> =>
    request<void>(triggerPath(poolId, trigger), { method: 'DELETE' }),

  /** The Lambda module's function list, reduced to what the trigger picker shows. */
  listLambdaFunctions: async (): Promise<LambdaFunctionOption[]> =>
    (await request<{ functions: LambdaFunctionOption[] }>('/lambda/functions')).functions.map(
      ({ functionName, functionArn }) => ({ functionName, functionArn }),
    ),
};
