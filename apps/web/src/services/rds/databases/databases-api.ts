import { request } from '../../../api/client';
import { encode, RDS_API_PATH } from '../rds-api';
import type {
  ClusterEndpoint,
  DatabaseSnapshot,
  DeleteDatabaseInput,
  LogFile,
  PendingMaintenanceAction,
  RdsEvent,
  Recommendation,
} from './databases-types';
import type { DatabaseKind } from '../rds-paths';

function basePath(kind: DatabaseKind, id: string): string {
  return `${RDS_API_PATH}/${kind === 'instance' ? 'db-instances' : 'db-clusters'}/${encode(id)}`;
}

/** The databases area's actions and per-database reads; see docs/screens/rds-databases.md. */
export const databasesApi = {
  stopInstance: (id: string, snapshotId?: string): Promise<void> =>
    request<void>(`${basePath('instance', id)}/stop`, { method: 'POST', body: { snapshotId } }),

  startInstance: (id: string): Promise<void> =>
    request<void>(`${basePath('instance', id)}/start`, { method: 'POST' }),

  rebootInstance: (id: string, forceFailover: boolean): Promise<void> =>
    request<void>(`${basePath('instance', id)}/reboot`, {
      method: 'POST',
      body: { forceFailover: forceFailover || undefined },
    }),

  promoteInstance: (id: string): Promise<void> =>
    request<void>(`${basePath('instance', id)}/promote`, { method: 'POST', body: {} }),

  deleteInstance: (id: string, input: DeleteDatabaseInput): Promise<void> =>
    request<void>(basePath('instance', id), { method: 'DELETE', body: input }),

  stopCluster: (id: string): Promise<void> =>
    request<void>(`${basePath('cluster', id)}/stop`, { method: 'POST' }),

  startCluster: (id: string): Promise<void> =>
    request<void>(`${basePath('cluster', id)}/start`, { method: 'POST' }),

  failoverCluster: (id: string): Promise<void> =>
    request<void>(`${basePath('cluster', id)}/failover`, { method: 'POST', body: {} }),

  deleteCluster: (id: string, input: DeleteDatabaseInput): Promise<void> =>
    request<void>(basePath('cluster', id), { method: 'DELETE', body: input }),

  listEvents: async (kind: DatabaseKind, id: string): Promise<RdsEvent[]> =>
    (await request<{ events: RdsEvent[] }>(`${basePath(kind, id)}/events`)).events,

  listLogFiles: async (id: string): Promise<LogFile[]> =>
    (await request<{ logFiles: LogFile[] }>(`${basePath('instance', id)}/logs`)).logFiles,

  readLogFile: async (id: string, fileName: string): Promise<string> =>
    (
      await request<{ content: string }>(
        `${basePath('instance', id)}/logs/content?fileName=${encode(fileName)}`,
      )
    ).content,

  listSnapshots: async (kind: DatabaseKind, id: string): Promise<DatabaseSnapshot[]> =>
    (await request<{ snapshots: DatabaseSnapshot[] }>(`${basePath(kind, id)}/snapshots`)).snapshots,

  listPendingMaintenanceActions: async (
    kind: DatabaseKind,
    id: string,
  ): Promise<PendingMaintenanceAction[]> =>
    (
      await request<{ actions: PendingMaintenanceAction[] }>(
        `${basePath(kind, id)}/pending-maintenance-actions`,
      )
    ).actions,

  listRecommendations: async (kind: DatabaseKind, id: string): Promise<Recommendation[]> =>
    (await request<{ recommendations: Recommendation[] }>(`${basePath(kind, id)}/recommendations`))
      .recommendations,

  listClusterEndpoints: async (id: string): Promise<ClusterEndpoint[]> =>
    (await request<{ endpoints: ClusterEndpoint[] }>(`${basePath('cluster', id)}/endpoints`))
      .endpoints,
};
