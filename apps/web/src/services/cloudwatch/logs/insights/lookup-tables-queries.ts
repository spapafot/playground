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
  /** The settings that the form was opened with; absent for a new table. */
  loaded?: LookupTableInput;
}

/** Creates a table, or saves the changes of an existing one. */
export function useSaveLookupTable(
  isNew: boolean,
): UseMutationResult<LookupTable, ApiError, SaveLookupTableVariables> {
  const queryClient = useQueryClient();
  return useMutation<LookupTable, ApiError, SaveLookupTableVariables>({
    mutationFn: ({ name, input, loaded }) =>
      isNew ? lookupTablesApi.create(name, input) : lookupTablesApi.update(name, input, loaded),
    onSuccess: (table) => {
      queryClient.setQueryData(lookupTableKeys.detail(table.name), table);
    },
    // With the edited table: after a refused save, its form takes over the new content
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: lookupTableKeys.all });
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
