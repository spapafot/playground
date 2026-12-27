import {
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { secretsManagerApi } from './secretsmanager-api';
import type {
  Database,
  DatabaseType,
  EncryptionKey,
  LambdaFunctionOption,
  RotationSettings,
  SecretDetail,
  SecretSummary,
  SecretValue,
  SecretVersion,
} from './secretsmanager-types';

export const secretsManagerKeys = {
  all: ['secretsmanager'] as const,
  /** Prefix of both list variants. */
  secretLists: ['secretsmanager', 'secrets'] as const,
  secrets: (includePlannedDeletion: boolean) =>
    ['secretsmanager', 'secrets', { includePlannedDeletion }] as const,
  /** Prefix of everything about one secret (detail, versions, policy, rotation settings). */
  secret: (name: string) => ['secretsmanager', 'secret', name] as const,
  versions: (name: string) => ['secretsmanager', 'secret', name, 'versions'] as const,
  policy: (name: string) => ['secretsmanager', 'secret', name, 'policy'] as const,
  rotationSettings: (name: string) => ['secretsmanager', 'secret', name, 'rotation'] as const,
  encryptionKeys: ['secretsmanager', 'encryption-keys'] as const,
  databases: (type: DatabaseType) => ['secretsmanager', 'databases', type] as const,
  lambdaFunctions: ['secretsmanager', 'lambda-functions'] as const,
};

export function useSecrets(
  includePlannedDeletion: boolean,
): UseQueryResult<SecretSummary[], ApiError> {
  return useQuery<SecretSummary[], ApiError>({
    queryKey: secretsManagerKeys.secrets(includePlannedDeletion),
    queryFn: () => secretsManagerApi.listSecrets(includePlannedDeletion),
  });
}

export function useSecret(name: string): UseQueryResult<SecretDetail, ApiError> {
  return useQuery<SecretDetail, ApiError>({
    queryKey: secretsManagerKeys.secret(name),
    queryFn: () => secretsManagerApi.getSecret(name),
  });
}

export function useSecretVersions(
  name: string,
  enabled = true,
): UseQueryResult<SecretVersion[], ApiError> {
  return useQuery<SecretVersion[], ApiError>({
    queryKey: secretsManagerKeys.versions(name),
    queryFn: () => secretsManagerApi.listVersions(name),
    enabled,
  });
}

export function useSecretPolicy(name: string): UseQueryResult<string | null, ApiError> {
  return useQuery<string | null, ApiError>({
    queryKey: secretsManagerKeys.policy(name),
    queryFn: () => secretsManagerApi.getPolicy(name),
  });
}

/** The API reads the secret's value for it, which sets "Last retrieved": only for the form. */
export function useRotationSettings(name: string): UseQueryResult<RotationSettings, ApiError> {
  return useQuery<RotationSettings, ApiError>({
    queryKey: secretsManagerKeys.rotationSettings(name),
    queryFn: () => secretsManagerApi.getRotationSettings(name),
  });
}

export function useEncryptionKeys(): UseQueryResult<EncryptionKey[], ApiError> {
  return useQuery<EncryptionKey[], ApiError>({
    queryKey: secretsManagerKeys.encryptionKeys,
    queryFn: secretsManagerApi.listEncryptionKeys,
  });
}

export function useDatabases(type: DatabaseType): UseQueryResult<Database[], ApiError> {
  return useQuery<Database[], ApiError>({
    queryKey: secretsManagerKeys.databases(type),
    queryFn: () => secretsManagerApi.listDatabases(type),
  });
}

export function useLambdaFunctions(): UseQueryResult<LambdaFunctionOption[], ApiError> {
  return useQuery<LambdaFunctionOption[], ApiError>({
    queryKey: secretsManagerKeys.lambdaFunctions,
    queryFn: secretsManagerApi.listLambdaFunctions,
  });
}

/**
 * A mutation that refreshes the lists, the dashboard count and everything about the secrets it
 * names. It also does after a refusal, as the secret may have changed elsewhere. Pass the names
 * the mutation changes (none for a create).
 */
export function useSecretsManagerMutation<TVariables, TResult = void>(
  mutationFn: (variables: TVariables) => Promise<TResult>,
  secretNames: (variables: TVariables) => string[] = () => [],
): UseMutationResult<TResult, ApiError, TVariables> {
  const queryClient = useQueryClient();
  return useMutation<TResult, ApiError, TVariables>({
    mutationFn,
    onSettled: async (_result, _error, variables) => {
      const keys: QueryKey[] = [
        secretsManagerKeys.secretLists,
        queryKeys.services,
        ...secretNames(variables).map((name) => secretsManagerKeys.secret(name)),
      ];
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
  });
}

/**
 * Reads the secret value only when asked. A mutation, not a query, so the value lives in the
 * component that asked for it and is never cached: reset() hides it again.
 */
export function useRetrieveSecretValue(
  name: string,
): UseMutationResult<SecretValue, ApiError, void> {
  const queryClient = useQueryClient();
  return useMutation<SecretValue, ApiError, void>({
    mutationFn: () => secretsManagerApi.getSecretValue(name),
    // Retrieving sets "Last retrieved" on the secret
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: secretsManagerKeys.secret(name), exact: true }),
        queryClient.invalidateQueries({ queryKey: secretsManagerKeys.secretLists }),
      ]);
    },
  });
}
