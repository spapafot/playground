import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { cognitoKeys, useCognitoMutation } from '../cognito-queries';
import { authenticationApi, type IamRoleOption } from './authentication-api';
import type { MfaConfigDetail, SessionTracking } from './authentication-types';

/** Under the pool's key, so a settings save that refreshes the pool refreshes this too. */
export const authenticationKeys = {
  mfaConfig: (poolId: string) => cognitoKeys.poolPart(poolId, 'mfa-config'),
  sessionTracking: (poolId: string) => cognitoKeys.poolPart(poolId, 'session-tracking'),
  /** Its own key: the IAM pages keep their full role list under theirs. */
  iamRoles: [...cognitoKeys.all, 'authentication', 'iam-roles'] as const,
};

export function useIamRoleOptions(): UseQueryResult<IamRoleOption[], ApiError> {
  return useQuery<IamRoleOption[], ApiError>({
    queryKey: authenticationKeys.iamRoles,
    queryFn: authenticationApi.listIamRoles,
  });
}

export function useMfaConfig(poolId: string): UseQueryResult<MfaConfigDetail, ApiError> {
  return useQuery<MfaConfigDetail, ApiError>({
    queryKey: authenticationKeys.mfaConfig(poolId),
    queryFn: () => authenticationApi.getMfaConfig(poolId),
    enabled: poolId !== '',
  });
}

export function useSessionTracking(poolId: string): UseQueryResult<SessionTracking, ApiError> {
  return useQuery<SessionTracking, ApiError>({
    queryKey: authenticationKeys.sessionTracking(poolId),
    queryFn: () => authenticationApi.getSessionTracking(poolId),
    enabled: poolId !== '',
  });
}

export interface PoolSettingChange<Value> {
  poolId: string;
  value: Value;
}

/** Saves one settings section and refreshes everything the pool's pages show. */
export function usePoolSettingMutation<Value>(
  save: (poolId: string, value: Value) => Promise<void>,
): UseMutationResult<void, ApiError, PoolSettingChange<Value>> {
  return useCognitoMutation(
    ({ poolId, value }: PoolSettingChange<Value>) => save(poolId, value),
    ({ poolId }) => [cognitoKeys.userPool(poolId)],
  );
}
