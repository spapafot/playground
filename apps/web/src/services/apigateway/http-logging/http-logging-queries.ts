import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { apigatewayKeys } from '../apigateway-queries';
import type { HttpStage } from '../apigateway-types';
import { httpLoggingApi, type SaveAccessLogInput } from './http-logging-api';

export interface AccessLogChange {
  stageName: string;
  /** The new settings, or null to stop writing access logs. */
  input: SaveAccessLogInput | null;
}

export function useSaveAccessLog(
  apiId: string,
): UseMutationResult<HttpStage, ApiError, AccessLogChange> {
  const queryClient = useQueryClient();
  return useMutation<HttpStage, ApiError, AccessLogChange>({
    mutationFn: ({ stageName, input }) =>
      input === null
        ? httpLoggingApi.remove(apiId, stageName)
        : httpLoggingApi.update(apiId, stageName, input),
    // The dialog needs the stored settings after a refused save
    onSettled: () => queryClient.invalidateQueries({ queryKey: apigatewayKeys.httpStages(apiId) }),
  });
}

export interface LogGroupOption {
  name: string;
}

/** The CloudWatch Logs log groups a stage can write to; the group must exist first. */
export function useLogGroupOptions(): UseQueryResult<LogGroupOption[], ApiError> {
  return useQuery<LogGroupOption[], ApiError>({
    queryKey: ['apigateway', 'log-groups'],
    queryFn: async () =>
      (await request<{ logGroups: LogGroupOption[] }>('/cloudwatch/log-groups')).logGroups,
    retry: false,
  });
}
