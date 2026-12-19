import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { TRANSITION_POLL_INTERVAL_MS, useInvalidateTables } from '../dynamodb-queries';
import type {
  Backup,
  BackupDetail,
  PointInTimeRestoreInput,
  RestoreOptions,
} from '../dynamodb-types';
import { backupsApi } from './backups-api';

export const backupKeys = {
  all: ['dynamodb', 'backups'] as const,
  list: (tableName: string | null) => ['dynamodb', 'backups', 'list', tableName] as const,
  detail: (backupArn: string) => ['dynamodb', 'backups', 'detail', backupArn] as const,
};

/** Backups take seconds to become available; the list polls until none is being created. */
function pollWhileCreating(backups: Backup[] | undefined): number | false {
  return backups?.some((backup) => backup.status === 'CREATING')
    ? TRANSITION_POLL_INTERVAL_MS
    : false;
}

/** All backups, or one table's when a name is given. */
export function useBackups(tableName?: string): UseQueryResult<Backup[], ApiError> {
  return useQuery<Backup[], ApiError>({
    queryKey: backupKeys.list(tableName ?? null),
    queryFn: () => backupsApi.listBackups(tableName),
    refetchInterval: (query) => pollWhileCreating(query.state.data),
  });
}

export function useBackup(backupArn: string): UseQueryResult<BackupDetail, ApiError> {
  return useQuery<BackupDetail, ApiError>({
    queryKey: backupKeys.detail(backupArn),
    queryFn: () => backupsApi.getBackup(backupArn),
    enabled: backupArn !== '',
  });
}

function useInvalidateBackups(): () => Promise<void> {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: backupKeys.all });
}

export function useCreateBackup(): UseMutationResult<
  Backup,
  ApiError,
  { tableName: string; backupName: string }
> {
  const invalidateBackups = useInvalidateBackups();
  return useMutation<Backup, ApiError, { tableName: string; backupName: string }>({
    mutationFn: ({ tableName, backupName }) => backupsApi.createBackup(tableName, backupName),
    onSuccess: () => invalidateBackups(),
  });
}

export function useDeleteBackup(): UseMutationResult<void, ApiError, string> {
  const invalidateBackups = useInvalidateBackups();
  return useMutation<void, ApiError, string>({
    mutationFn: backupsApi.deleteBackup,
    onSuccess: () => invalidateBackups(),
  });
}

export function useRestoreFromBackup(
  backupArn: string,
): UseMutationResult<{ name: string }, ApiError, RestoreOptions> {
  const invalidateTables = useInvalidateTables();
  return useMutation<{ name: string }, ApiError, RestoreOptions>({
    mutationFn: (options) => backupsApi.restoreFromBackup(backupArn, options),
    onSuccess: () => invalidateTables(),
  });
}

export function useRestoreToPointInTime(
  tableName: string,
): UseMutationResult<{ name: string }, ApiError, PointInTimeRestoreInput> {
  const invalidateTables = useInvalidateTables();
  return useMutation<{ name: string }, ApiError, PointInTimeRestoreInput>({
    mutationFn: (input) => backupsApi.restoreToPointInTime(tableName, input),
    onSuccess: () => invalidateTables(),
  });
}
