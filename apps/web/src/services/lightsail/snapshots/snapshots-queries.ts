import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { lightsailQueryKeys, pollWhile, useLightsailMutation } from '../lightsail-queries';
import { snapshotsApi } from './snapshots-api';
import type { ExportRecordSummary } from './snapshots-types';

const IN_PROGRESS_EXPORT_STATES = new Set(['Started']);

/** True while an export task runs (the emulator finishes it in about half a second). */
export function isExportInProgress(record: ExportRecordSummary): boolean {
  return IN_PROGRESS_EXPORT_STATES.has(record.state);
}

export function useExportRecords(): UseQueryResult<ExportRecordSummary[], ApiError> {
  return useQuery<ExportRecordSummary[], ApiError>({
    queryKey: lightsailQueryKeys.exports,
    queryFn: snapshotsApi.listExportRecords,
    refetchInterval: pollWhile((records: ExportRecordSummary[]) =>
      records.some(isExportInProgress),
    ),
  });
}

export function useExportSnapshot(): UseMutationResult<
  ExportRecordSummary | null,
  ApiError,
  string
> {
  return useLightsailMutation(snapshotsApi.exportSnapshot, [lightsailQueryKeys.exports]);
}
