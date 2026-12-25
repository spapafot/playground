import { request } from '../../../api/client';
import { userPoolApiPath } from '../cognito-queries';
import type { SettableReplicaStatus, UserPoolReplica } from './replicas-types';

function replicasPath(poolId: string): string {
  return `${userPoolApiPath(poolId)}/replicas`;
}

function replicaPath(poolId: string, regionName: string): string {
  return `${replicasPath(poolId)}/${encodeURIComponent(regionName)}`;
}

export const replicasApi = {
  /** The pool itself is one of them, the primary comes first. */
  listReplicas: async (poolId: string): Promise<UserPoolReplica[]> =>
    (await request<{ replicas: UserPoolReplica[] }>(replicasPath(poolId))).replicas,

  createReplica: async (poolId: string, regionName: string): Promise<UserPoolReplica> =>
    (
      await request<{ replica: UserPoolReplica }>(replicasPath(poolId), {
        method: 'POST',
        body: { regionName },
      })
    ).replica,

  setReplicaStatus: (
    poolId: string,
    regionName: string,
    status: SettableReplicaStatus,
  ): Promise<void> =>
    request<void>(replicaPath(poolId, regionName), { method: 'PATCH', body: { status } }),

  deleteReplica: (poolId: string, regionName: string): Promise<void> =>
    request<void>(replicaPath(poolId, regionName), { method: 'DELETE' }),
};
