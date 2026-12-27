import type { IngestionJob } from './knowledge-bases-types';

const MAX_SHOWN_REASONS = 3;

export interface SyncFailure {
  dataSourceId: string;
  dataSourceName: string;
  failedCount: number;
  reasons: string;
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
