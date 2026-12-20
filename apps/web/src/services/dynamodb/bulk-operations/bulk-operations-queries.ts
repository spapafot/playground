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

// A cancel moves through CANCELLING on its own too, so pages keep polling until it settles
const CHANGING_STATUSES: ReadonlySet<string> = new Set(['IN_PROGRESS', 'CANCELLING']);

/** How often to refresh operations that are still changing, or false once all have settled. */
export function bulkOperationsPollInterval(
  operations: BulkOperation[] | undefined,
): number | false {
  return operations?.some((operation) => CHANGING_STATUSES.has(operation.status))
    ? TRANSITION_POLL_INTERVAL_MS
    : false;
}

export function useBulkOperations(): UseQueryResult<BulkOperation[], ApiError> {
  return useQuery<BulkOperation[], ApiError>({
    queryKey: bulkOperationKeys.all,
    queryFn: bulkOperationsApi.listBulkOperations,
    refetchInterval: (query) => bulkOperationsPollInterval(query.state.data),
  });
}

export function useBulkOperation(operationArn: string): UseQueryResult<BulkOperation, ApiError> {
  return useQuery<BulkOperation, ApiError>({
    queryKey: bulkOperationKeys.detail(operationArn),
    queryFn: () => bulkOperationsApi.getBulkOperation(operationArn),
    enabled: operationArn !== '',
    refetchInterval: (query) =>
      bulkOperationsPollInterval(query.state.data ? [query.state.data] : undefined),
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
