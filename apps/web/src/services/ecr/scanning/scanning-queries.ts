import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { repositoryApiPath } from '../ecr-api';
import { ecrQueryKeys } from '../ecr-queries';

const UNFINISHED_STATUSES: ReadonlySet<string> = new Set(['IN_PROGRESS', 'PENDING']);
const SCAN_POLL_INTERVAL_MS = 2000;
const SCAN_LIMIT_ERROR = 'LimitExceededException';

export interface ScanSettings {
  scanFrequency: string;
  appliedFilters: string[];
}

export interface ScanFinding {
  name: string;
  severity: string;
  description: string | null;
  uri: string | null;
  packageName: string | null;
  packageVersion: string | null;
}

export interface ImageScan {
  status: string;
  description: string | null;
  completedAt: string | null;
  severityCounts: Record<string, number>;
  findings: ScanFinding[];
}

function scanKey(repositoryName: string, digest: string) {
  return [...ecrQueryKeys.image(repositoryName, digest), 'scan'] as const;
}

function scanApiPath(repositoryName: string, digest: string): string {
  return `${repositoryApiPath(repositoryName)}/images/${encodeURIComponent(digest)}/scan`;
}

export function useScanSettings(repositoryName: string): UseQueryResult<ScanSettings, ApiError> {
  return useQuery<ScanSettings, ApiError>({
    queryKey: ecrQueryKeys.scanSettings(repositoryName),
    queryFn: async () =>
      (
        await request<{ scanSettings: ScanSettings }>(
          `${repositoryApiPath(repositoryName)}/scan-settings`,
        )
      ).scanSettings,
  });
}

/** The last scan of an image, read again while it runs; null when it was never scanned. */
export function useImageScan(
  repositoryName: string,
  digest: string,
): UseQueryResult<ImageScan | null, ApiError> {
  return useQuery<ImageScan | null, ApiError>({
    queryKey: scanKey(repositoryName, digest),
    queryFn: async () =>
      (await request<{ scan: ImageScan | null }>(scanApiPath(repositoryName, digest))).scan,
    refetchInterval: (query) =>
      UNFINISHED_STATUSES.has(query.state.data?.status ?? '') ? SCAN_POLL_INTERVAL_MS : false,
  });
}

/** Starts a basic scan of an image, with its messages. */
export function useStartScan(
  repositoryName: string,
): Pick<
  UseMutationResult<void, ApiError, { digest: string; label: string }>,
  'mutate' | 'isPending'
> {
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const reportError = useReportError();
  return useMutation<void, ApiError, { digest: string; label: string }>({
    mutationFn: ({ digest }) =>
      request<void>(scanApiPath(repositoryName, digest), { method: 'POST' }),
    onSuccess: async (_result, { digest, label }) => {
      notify({
        type: 'success',
        content: `The scan of ${label} was started. The image's page shows its result.`,
      });
      await queryClient.invalidateQueries({ queryKey: scanKey(repositoryName, digest) });
    },
    onError: (error, { label }) => {
      if (error.code !== SCAN_LIMIT_ERROR) {
        reportError(error, 'Failed to start the scan');
        return;
      }
      notify({
        type: 'error',
        header: 'Failed to start the scan',
        content: `${label} was already scanned in the last 24 hours. An image can be scanned once in 24 hours.`,
      });
    },
  });
}
