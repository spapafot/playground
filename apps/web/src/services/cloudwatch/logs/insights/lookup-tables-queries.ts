import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import {
  lookupTablesApi,
  type LookupTable,
  type LookupTableInput,
  type LookupTableSummary,
} from './lookup-tables-api';

export const lookupTableKeys = {
  all: ['cloudwatch', 'insights', 'lookup-tables'] as const,
  detail: (name: string) => ['cloudwatch', 'insights', 'lookup-tables', name] as const,
};

export function useLookupTables(): UseQueryResult<LookupTableSummary[], ApiError> {
  return useQuery<LookupTableSummary[], ApiError>({
    queryKey: lookupTableKeys.all,
    queryFn: lookupTablesApi.list,
  });
}

export function useLookupTable(name: string): UseQueryResult<LookupTable, ApiError> {
  return useQuery<LookupTable, ApiError>({
    queryKey: lookupTableKeys.detail(name),
    queryFn: () => lookupTablesApi.get(name),
    retry: false,
  });
}

export interface SaveLookupTableVariables {
  name: string;
  input: LookupTableInput;
}

/** Creates a table, or replaces the description and content of an existing one. */
export function useSaveLookupTable(
  isNew: boolean,
): UseMutationResult<LookupTable, ApiError, SaveLookupTableVariables> {
  const queryClient = useQueryClient();
  return useMutation<LookupTable, ApiError, SaveLookupTableVariables>({
    mutationFn: ({ name, input }) =>
      isNew ? lookupTablesApi.create(name, input) : lookupTablesApi.update(name, input),
    onSuccess: (table) => {
      queryClient.setQueryData(lookupTableKeys.detail(table.name), table);
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: lookupTableKeys.all, exact: true });
    },
  });
}

export function useDeleteLookupTable(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: lookupTablesApi.remove,
    onSettled: async () => {
      // Only the list: an open table refetching after its deletion would answer 404
      await queryClient.invalidateQueries({ queryKey: lookupTableKeys.all, exact: true });
    },
  });
}
