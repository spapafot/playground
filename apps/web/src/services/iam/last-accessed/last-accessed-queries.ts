import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { type LastAccessedReport, lastAccessedApi } from './last-accessed-api';

export function useLastAccessed(arn: string): UseQueryResult<LastAccessedReport, ApiError> {
  return useQuery<LastAccessedReport, ApiError>({
    queryKey: ['iam', 'last-accessed', arn],
    queryFn: () => lastAccessedApi.getLastAccessed(arn),
  });
}
