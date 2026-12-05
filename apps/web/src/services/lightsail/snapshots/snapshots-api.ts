import { request } from '../../../api/client';
import { resourceApiPath } from '../lightsail-api';
import type { ExportRecordSummary } from './snapshots-types';

/** Exports to Amazon EC2; the snapshot lists come from the instances, storage and databases APIs. */
export const snapshotsApi = {
  /** The new record, or null when the emulator does not list it yet. */
  exportSnapshot: async (snapshotName: string): Promise<ExportRecordSummary | null> =>
    (
      await request<{ exportRecord: ExportRecordSummary | null }>(
        `${resourceApiPath('snapshots', snapshotName)}/export`,
        { method: 'POST' },
      )
    ).exportRecord,

  listExportRecords: async (): Promise<ExportRecordSummary[]> =>
    (await request<{ exportRecords: ExportRecordSummary[] }>('/lightsail/exports')).exportRecords,
};
