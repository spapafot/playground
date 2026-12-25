import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { cognitoKeys, useCognitoMutation } from '../cognito-queries';
import { replicasApi } from './replicas-api';
import type { SettableReplicaStatus, UserPoolReplica } from './replicas-types';

const POLL_INTERVAL_MS = 1500;

function replicasKey(poolId: string) {
  return cognitoKeys.poolPart(poolId, 'replicas');
}

function isChanging({ status }: UserPoolReplica): boolean {
  return status === 'CREATING' || status === 'DELETING';
}

export function useReplicas(poolId: string): UseQueryResult<UserPoolReplica[], ApiError> {
  return useQuery<UserPoolReplica[], ApiError>({
    queryKey: replicasKey(poolId),
    queryFn: () => replicasApi.listReplicas(poolId),
    refetchInterval: ({ state }) => (state.data?.some(isChanging) ? POLL_INTERVAL_MS : false),
  });
}

/** The list of pools names each pool's Regions; it is read again when it opens. */
export function useCreateReplica(
  poolId: string,
): UseMutationResult<UserPoolReplica, ApiError, string> {
  return useCognitoMutation(
    (regionName) => replicasApi.createReplica(poolId, regionName),
    () => [replicasKey(poolId)],
  );
}

export function useSetReplicaStatus(
  poolId: string,
): UseMutationResult<void, ApiError, { regionName: string; status: SettableReplicaStatus }> {
  return useCognitoMutation(
    ({ regionName, status }) => replicasApi.setReplicaStatus(poolId, regionName, status),
    () => [replicasKey(poolId)],
  );
}

export function useDeleteReplica(poolId: string): UseMutationResult<void, ApiError, string> {
  return useCognitoMutation(
    (regionName) => replicasApi.deleteReplica(poolId, regionName),
    () => [replicasKey(poolId)],
  );
}
