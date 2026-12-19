import { request } from '../../../api/client';
import type {
  Backup,
  BackupDetail,
  PointInTimeRestoreInput,
  RestoreOptions,
} from '../dynamodb-types';

const BACKUPS_PATH = '/dynamodb/backups';

function backupPath(backupArn: string): string {
  return `${BACKUPS_PATH}/${encodeURIComponent(backupArn)}`;
}

export const backupsApi = {
  listBackups: async (tableName?: string): Promise<Backup[]> => {
    const query = tableName ? `?${new URLSearchParams({ tableName }).toString()}` : '';
    const body = await request<{ backups: Backup[] }>(`${BACKUPS_PATH}${query}`);
    return body.backups;
  },

  getBackup: async (backupArn: string): Promise<BackupDetail> => {
    const body = await request<{ backup: BackupDetail }>(backupPath(backupArn));
    return body.backup;
  },

  createBackup: async (tableName: string, backupName: string): Promise<Backup> => {
    const body = await request<{ backup: Backup }>(BACKUPS_PATH, {
      method: 'POST',
      body: { tableName, backupName },
    });
    return body.backup;
  },

  deleteBackup: (backupArn: string): Promise<void> =>
    request<void>(backupPath(backupArn), { method: 'DELETE' }),

  restoreFromBackup: (backupArn: string, options: RestoreOptions): Promise<{ name: string }> =>
    request<{ name: string }>(`${backupPath(backupArn)}/restore`, {
      method: 'POST',
      body: options,
    }),

  restoreToPointInTime: (
    tableName: string,
    input: PointInTimeRestoreInput,
  ): Promise<{ name: string }> =>
    request<{ name: string }>(`/dynamodb/tables/${encodeURIComponent(tableName)}/restore`, {
      method: 'POST',
      body: input,
    }),
};
