import { request } from '../../../api/client';
import { encode, RDS_API_PATH } from '../rds-api';
import type { DatabaseKind } from '../rds-paths';
import type {
  AutomatedBackup,
  AutomatedBackupRef,
  CopySnapshotInput,
  CreateKmsKeyInput,
  ExportTask,
  KmsKey,
  Snapshot,
  StartExportTaskInput,
  UpgradeTarget,
} from './backups-types';

/**
 * The prefix of the export pickers, which is also the `serviceId` the shared S3 and service
 * role fields build their request paths from (`/rds/export/s3-buckets`).
 */
export const EXPORT_PICKERS_PATH = `${RDS_API_PATH}/export`;
export const EXPORT_PICKERS_SERVICE_ID = EXPORT_PICKERS_PATH.slice(1);

function snapshotsPath(kind: DatabaseKind): string {
  return `${RDS_API_PATH}/${kind === 'instance' ? 'db-snapshots' : 'db-cluster-snapshots'}`;
}

/** The backups area's calls; see docs/screens/rds-backups.md. */
export const backupsApi = {
  listSnapshots: async (kind: DatabaseKind): Promise<Snapshot[]> =>
    (await request<{ snapshots: Snapshot[] }>(snapshotsPath(kind))).snapshots,

  getSnapshot: async (kind: DatabaseKind, id: string): Promise<Snapshot> =>
    (await request<{ snapshot: Snapshot }>(`${snapshotsPath(kind)}/${encode(id)}`)).snapshot,

  createSnapshot: async (
    kind: DatabaseKind,
    databaseId: string,
    snapshotId: string,
  ): Promise<Snapshot> =>
    (
      await request<{ snapshot: Snapshot }>(snapshotsPath(kind), {
        method: 'POST',
        body:
          kind === 'instance'
            ? { snapshotId, instanceId: databaseId }
            : { snapshotId, clusterId: databaseId },
      })
    ).snapshot,

  copySnapshot: async (
    kind: DatabaseKind,
    sourceId: string,
    input: CopySnapshotInput,
  ): Promise<Snapshot> =>
    (
      await request<{ snapshot: Snapshot }>(`${snapshotsPath(kind)}/${encode(sourceId)}/copy`, {
        method: 'POST',
        body: input,
      })
    ).snapshot,

  listUpgradeTargets: async (id: string): Promise<UpgradeTarget[]> =>
    (
      await request<{ upgradeTargets: UpgradeTarget[] }>(
        `${snapshotsPath('instance')}/${encode(id)}/upgrade-targets`,
      )
    ).upgradeTargets,

  upgradeSnapshot: async (id: string, engineVersion: string): Promise<Snapshot> =>
    (
      await request<{ snapshot: Snapshot }>(`${snapshotsPath('instance')}/${encode(id)}`, {
        method: 'PATCH',
        body: { engineVersion },
      })
    ).snapshot,

  deleteSnapshot: (kind: DatabaseKind, id: string): Promise<void> =>
    request<void>(`${snapshotsPath(kind)}/${encode(id)}`, { method: 'DELETE' }),

  listExportTasks: async (): Promise<ExportTask[]> =>
    (await request<{ exportTasks: ExportTask[] }>(`${RDS_API_PATH}/export-tasks`)).exportTasks,

  startExportTask: async (input: StartExportTaskInput): Promise<ExportTask> =>
    (
      await request<{ exportTask: ExportTask }>(`${RDS_API_PATH}/export-tasks`, {
        method: 'POST',
        body: input,
      })
    ).exportTask,

  cancelExportTask: (id: string): Promise<void> =>
    request<void>(`${RDS_API_PATH}/export-tasks/${encode(id)}/cancel`, { method: 'POST' }),

  listAutomatedBackups: async (): Promise<AutomatedBackup[]> =>
    (await request<{ automatedBackups: AutomatedBackup[] }>(`${RDS_API_PATH}/automated-backups`))
      .automatedBackups,

  deleteAutomatedBackup: ({ kind, resourceId }: AutomatedBackupRef): Promise<void> =>
    request<void>(`${RDS_API_PATH}/automated-backups/${kind}s/${encode(resourceId)}`, {
      method: 'DELETE',
    }),

  listKmsKeys: async (): Promise<KmsKey[]> =>
    (await request<{ keys: KmsKey[] }>(`${EXPORT_PICKERS_PATH}/kms-keys`)).keys,

  createKmsKey: async (input: CreateKmsKeyInput): Promise<KmsKey> =>
    (
      await request<{ key: KmsKey }>(`${EXPORT_PICKERS_PATH}/kms-keys`, {
        method: 'POST',
        body: input,
      })
    ).key,
};
