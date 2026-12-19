import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { dynamodbKeys, TRANSITION_POLL_INTERVAL_MS } from '../dynamodb-queries';
import type { BulkOperation, BulkPutInput } from '../dynamodb-types';
import { bulkOperationsApi } from './bulk-operations-api';

export const bulkOperationKeys = {
  all: ['dynamodb', 'bulk-operations'] as const,
  detail: (operationArn: string) => ['dynamodb', 'bulk-operations', operationArn] as const,
};

const IN_PROGRESS = 'IN_PROGRESS';

export function useBulkOperations(): UseQueryResult<BulkOperation[], ApiError> {
  return useQuery<BulkOperation[], ApiError>({
    queryKey: bulkOperationKeys.all,
    queryFn: bulkOperationsApi.listBulkOperations,
    refetchInterval: (query) =>
      query.state.data?.some((operation) => operation.status === IN_PROGRESS)
        ? TRANSITION_POLL_INTERVAL_MS
        : false,
  });
}

export function useBulkOperation(operationArn: string): UseQueryResult<BulkOperation, ApiError> {
  return useQuery<BulkOperation, ApiError>({
    queryKey: bulkOperationKeys.detail(operationArn),
    queryFn: () => bulkOperationsApi.getBulkOperation(operationArn),
    enabled: operationArn !== '',
    refetchInterval: (query) =>
      query.state.data?.status === IN_PROGRESS ? TRANSITION_POLL_INTERVAL_MS : false,
  });
}

/** A bulk put writes items, so the table's item pages refresh too. */
export function useStartBulkPut(): UseMutationResult<BulkOperation, ApiError, BulkPutInput> {
  const queryClient = useQueryClient();
  return useMutation<BulkOperation, ApiError, BulkPutInput>({
    mutationFn: bulkOperationsApi.startBulkPut,
    onSuccess: async (_operation, input) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: bulkOperationKeys.all }),
        queryClient.invalidateQueries({ queryKey: dynamodbKeys.items(input.tableName) }),
      ]);
    },
  });
}

export function useCancelBulkOperation(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: bulkOperationsApi.cancelBulkOperation,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: bulkOperationKeys.all }),
  });
}
