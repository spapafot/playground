import type { DataSource, IngestionJob } from './knowledge-bases-types';

const MAX_SHOWN_REASONS = 3;

export interface SyncFailure {
  dataSourceId: string;
  dataSourceName: string;
  failedCount: number;
  reasons: string;
}

export interface EmptySync {
  dataSourceId: string;
  dataSourceName: string;
  deletedCount: number;
}

function reasonsText(failureReasons: readonly string[]): string {
  const shown = failureReasons.slice(0, MAX_SHOWN_REASONS).join(' ');
  const hiddenCount = failureReasons.length - MAX_SHOWN_REASONS;
  return hiddenCount > 0 ? `${shown} And ${hiddenCount} more, see the warnings.` : shown;
}

/** The files that the last sync of a data source could not add, or null when it added all. */
export function toSyncFailure(
  dataSource: { id: string; name: string },
  latestSync: IngestionJob | null,
): SyncFailure | null {
  const failedCount = latestSync?.statistics?.documentsFailed ?? 0;
  if (!latestSync || failedCount === 0 || latestSync.failureReasons.length === 0) return null;
  return {
    dataSourceId: dataSource.id,
    dataSourceName: dataSource.name,
    failedCount,
    reasons: reasonsText(latestSync.failureReasons),
  };
}

/** The last sync of an S3 data source when it found no file, or null. */
export function toEmptySync(
  { id, name, s3Uri }: Pick<DataSource, 'id' | 'name' | 's3Uri'>,
  latestSync: IngestionJob | null,
): EmptySync | null {
  if (s3Uri === null || latestSync?.status !== 'COMPLETE' || !latestSync.statistics) return null;
  const { documentsScanned, documentsDeleted } = latestSync.statistics;
  if (documentsScanned > 0) return null;
  return { dataSourceId: id, dataSourceName: name, deletedCount: documentsDeleted };
}
