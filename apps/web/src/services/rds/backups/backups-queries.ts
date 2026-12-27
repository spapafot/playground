import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { saveWithServiceRole } from '../../../components/save-with-service-role';
import { type ServiceRoleChoice, serviceRolesQueryKey } from '../../../components/service-role';
import type { DatabaseKind } from '../rds-paths';
import {
  isTransitionalStatus,
  rdsKeys,
  TRANSITION_POLL_INTERVAL_MS,
  useRdsMutation,
} from '../rds-queries';
import { backupsApi, EXPORT_PICKERS_SERVICE_ID } from './backups-api';
import { isExportRunning } from './backups-format';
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

function snapshotsArea(kind: DatabaseKind) {
  return rdsKeys.area(kind === 'instance' ? 'snapshots' : 'cluster-snapshots');
}

/**
 * The area's keys. A snapshot list is its area's own key, so creating or deleting a snapshot
 * refreshes every finer key under it too (the databases area's per-database snapshot lists).
 */
export const backupsKeys = {
  snapshots: snapshotsArea,
  snapshot: (kind: DatabaseKind, id: string) =>
    rdsKeys.resource(kind === 'instance' ? 'snapshots' : 'cluster-snapshots', id),
  exportTasks: rdsKeys.area('export-tasks'),
  automatedBackups: rdsKeys.area('automated-backups'),
  kmsKeys: [...rdsKeys.area('pickers'), 'export-kms-keys'] as const,
  /** The shared service role field's own key for the export role picker. */
  exportRoles: serviceRolesQueryKey(EXPORT_PICKERS_SERVICE_ID),
};

/** Snapshots settle in under a second; the lists poll while one is creating, copying or upgrading. */
function pollWhileChanging(items: readonly { status: string }[] | undefined): number | false {
  return items?.some((item) => isTransitionalStatus(item.status))
    ? TRANSITION_POLL_INTERVAL_MS
    : false;
}

export function useSnapshots(kind: DatabaseKind): UseQueryResult<Snapshot[], ApiError> {
  return useQuery<Snapshot[], ApiError>({
    queryKey: backupsKeys.snapshots(kind),
    queryFn: () => backupsApi.listSnapshots(kind),
    refetchInterval: (query) => pollWhileChanging(query.state.data),
  });
}

export function useSnapshot(kind: DatabaseKind, id: string): UseQueryResult<Snapshot, ApiError> {
  return useQuery<Snapshot, ApiError>({
    queryKey: backupsKeys.snapshot(kind, id),
    queryFn: () => backupsApi.getSnapshot(kind, id),
    refetchInterval: (query) =>
      query.state.data && isTransitionalStatus(query.state.data.status)
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export function useCreateSnapshot(): UseMutationResult<
  Snapshot,
  ApiError,
  { kind: DatabaseKind; databaseId: string; snapshotId: string }
> {
  return useRdsMutation(
    ({ kind, databaseId, snapshotId }) => backupsApi.createSnapshot(kind, databaseId, snapshotId),
    ({ kind }) => [backupsKeys.snapshots(kind), rdsKeys.area('events')],
  );
}

export function useCopySnapshot(): UseMutationResult<
  Snapshot,
  ApiError,
  { kind: DatabaseKind; sourceId: string; input: CopySnapshotInput }
> {
  return useRdsMutation(
    ({ kind, sourceId, input }) => backupsApi.copySnapshot(kind, sourceId, input),
    ({ kind }) => [backupsKeys.snapshots(kind)],
  );
}

/** The key holds the snapshot's version, so the targets are read again after an upgrade. */
export function useUpgradeTargets(snapshot: Snapshot): UseQueryResult<UpgradeTarget[], ApiError> {
  return useQuery<UpgradeTarget[], ApiError>({
    queryKey: [
      ...backupsKeys.snapshot('instance', snapshot.id),
      'upgrade-targets',
      snapshot.engineVersion,
    ],
    queryFn: () => backupsApi.listUpgradeTargets(snapshot.id),
  });
}

export function useUpgradeSnapshot(): UseMutationResult<
  Snapshot,
  ApiError,
  { id: string; engineVersion: string }
> {
  return useRdsMutation(
    ({ id, engineVersion }) => backupsApi.upgradeSnapshot(id, engineVersion),
    () => [backupsKeys.snapshots('instance')],
  );
}

export interface SnapshotRef {
  kind: DatabaseKind;
  id: string;
}

/** Deletes each snapshot in turn; the first failure stops the rest. */
export function useDeleteSnapshots(): UseMutationResult<void, ApiError, readonly SnapshotRef[]> {
  return useRdsMutation(
    async (snapshots) => {
      for (const { kind, id } of snapshots) await backupsApi.deleteSnapshot(kind, id);
    },
    (snapshots) => [...new Set(snapshots.map(({ kind }) => kind))].map(backupsKeys.snapshots),
    (snapshots) => snapshots.map(({ kind, id }) => backupsKeys.snapshot(kind, id)),
  );
}

export function useExportTasks(): UseQueryResult<ExportTask[], ApiError> {
  return useQuery<ExportTask[], ApiError>({
    queryKey: backupsKeys.exportTasks,
    queryFn: backupsApi.listExportTasks,
    refetchInterval: (query) =>
      query.state.data?.some((task) => isExportRunning(task.status) || task.status === 'CANCELING')
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export interface StartExportRequest extends Omit<StartExportTaskInput, 'iamRoleArn'> {
  role: ServiceRoleChoice;
}

/** A new role gets write access to the export's bucket. */
export function useStartExportTask(): UseMutationResult<ExportTask, ApiError, StartExportRequest> {
  return useRdsMutation(
    ({ role, ...input }) =>
      saveWithServiceRole(
        role,
        EXPORT_PICKERS_SERVICE_ID,
        (iamRoleArn) => backupsApi.startExportTask({ ...input, iamRoleArn }),
        { details: { bucketName: input.s3Bucket } },
      ),
    () => [backupsKeys.exportTasks, backupsKeys.exportRoles],
  );
}

/** Cancels each export in turn; the first failure stops the rest. */
export function useCancelExportTasks(): UseMutationResult<void, ApiError, readonly string[]> {
  return useRdsMutation(
    async (ids) => {
      for (const id of ids) await backupsApi.cancelExportTask(id);
    },
    () => [backupsKeys.exportTasks],
  );
}

export function useAutomatedBackups(): UseQueryResult<AutomatedBackup[], ApiError> {
  return useQuery<AutomatedBackup[], ApiError>({
    queryKey: backupsKeys.automatedBackups,
    queryFn: backupsApi.listAutomatedBackups,
  });
}

export function useDeleteAutomatedBackup(): UseMutationResult<void, ApiError, AutomatedBackupRef> {
  return useRdsMutation(backupsApi.deleteAutomatedBackup, () => [backupsKeys.automatedBackups]);
}

export function useKmsKeys(): UseQueryResult<KmsKey[], ApiError> {
  return useQuery<KmsKey[], ApiError>({
    queryKey: backupsKeys.kmsKeys,
    queryFn: backupsApi.listKmsKeys,
  });
}

export function useCreateKmsKey(): UseMutationResult<KmsKey, ApiError, CreateKmsKeyInput> {
  return useRdsMutation(backupsApi.createKmsKey, () => [backupsKeys.kmsKeys]);
}
