import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { cognitoKeys, useCognitoMutation } from '../cognito-queries';
import { providersApi } from './providers-api';
import type {
  IdentityProviderChanges,
  IdentityProviderDetail,
  IdentityProviderInput,
  IdentityProviderSummary,
  LambdaFunctionOption,
  LambdaTriggerAttachment,
  LambdaTriggerName,
} from './providers-types';

export const providersKeys = {
  identityProviders: (poolId: string) => cognitoKeys.poolPart(poolId, 'identity-providers'),
  identityProvider: (poolId: string, providerName: string) =>
    cognitoKeys.poolPart(poolId, 'identity-providers', providerName),
  signingCertificate: (poolId: string) => cognitoKeys.poolPart(poolId, 'signing-certificate'),
  /** Another service's list, cached under Cognito so the picker refreshes on its own. */
  lambdaFunctionOptions: [...cognitoKeys.all, 'lambda-function-options'] as const,
};

export function useIdentityProviders(
  poolId: string,
): UseQueryResult<IdentityProviderSummary[], ApiError> {
  return useQuery<IdentityProviderSummary[], ApiError>({
    queryKey: providersKeys.identityProviders(poolId),
    queryFn: () => providersApi.listIdentityProviders(poolId),
  });
}

export function useIdentityProvider(
  poolId: string,
  providerName: string,
): UseQueryResult<IdentityProviderDetail, ApiError> {
  return useQuery<IdentityProviderDetail, ApiError>({
    queryKey: providersKeys.identityProvider(poolId, providerName),
    queryFn: () => providersApi.getIdentityProvider(poolId, providerName),
  });
}

/** Read only while the "View signing certificate" dialog is open. */
export function useSigningCertificate(
  poolId: string,
  enabled: boolean,
): UseQueryResult<string, ApiError> {
  return useQuery<string, ApiError>({
    queryKey: providersKeys.signingCertificate(poolId),
    queryFn: () => providersApi.getSigningCertificate(poolId),
    enabled,
  });
}

export function useLambdaFunctionOptions(): UseQueryResult<LambdaFunctionOption[], ApiError> {
  return useQuery<LambdaFunctionOption[], ApiError>({
    queryKey: providersKeys.lambdaFunctionOptions,
    queryFn: providersApi.listLambdaFunctions,
  });
}

// Every save refreshes the whole pool: the app clients' identity provider options and the
// pool's Lambda triggers are read under the pool's key

export function useCreateIdentityProvider(poolId: string) {
  return useCognitoMutation(
    (input: IdentityProviderInput) => providersApi.createIdentityProvider(poolId, input),
    () => [cognitoKeys.userPool(poolId)],
  );
}

export function useUpdateIdentityProvider(poolId: string, providerName: string) {
  return useCognitoMutation(
    (changes: IdentityProviderChanges) =>
      providersApi.updateIdentityProvider(poolId, providerName, changes),
    () => [cognitoKeys.userPool(poolId)],
  );
}

/** The deleted provider's own query is not refetched, so its open page gets no 404. */
export function useDeleteIdentityProvider(poolId: string) {
  return useCognitoMutation(
    (providerName: string) => providersApi.deleteIdentityProvider(poolId, providerName),
    () => [cognitoKeys.userPool(poolId)],
    (providerName) => [providersKeys.identityProvider(poolId, providerName)],
  );
}

export function useSetLambdaTrigger(poolId: string) {
  return useCognitoMutation(
    ({
      trigger,
      attachment,
    }: {
      trigger: LambdaTriggerName;
      attachment: LambdaTriggerAttachment;
    }) => providersApi.setLambdaTrigger(poolId, trigger, attachment),
    () => [cognitoKeys.userPool(poolId)],
  );
}

export function useRemoveLambdaTrigger(poolId: string) {
  return useCognitoMutation(
    (trigger: LambdaTriggerName) => providersApi.removeLambdaTrigger(poolId, trigger),
    () => [cognitoKeys.userPool(poolId)],
  );
}
