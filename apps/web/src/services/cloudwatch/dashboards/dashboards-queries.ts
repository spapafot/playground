import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import {
  dashboardsApi,
  type CreateDashboardInput,
  type DashboardDetail,
  type DashboardSummary,
  type DashboardValidationMessage,
  type RenameDashboardInput,
} from './dashboards-api';

export const dashboardsQueryKeys = {
  dashboards: ['cloudwatch', 'dashboards'] as const,
  dashboard: (name: string) => ['cloudwatch', 'dashboards', name] as const,
};

export interface DashboardDeleteResult {
  succeededNames: string[];
  failures: { name: string; error: ApiError }[];
}

export function useDashboards(): UseQueryResult<DashboardSummary[], ApiError> {
  return useQuery<DashboardSummary[], ApiError>({
    queryKey: dashboardsQueryKeys.dashboards,
    queryFn: dashboardsApi.listDashboards,
  });
}

export function useDashboard(name: string): UseQueryResult<DashboardDetail, ApiError> {
  return useQuery<DashboardDetail, ApiError>({
    queryKey: dashboardsQueryKeys.dashboard(name),
    queryFn: () => dashboardsApi.getDashboard(name),
  });
}

export function useCreateDashboard(): UseMutationResult<
  DashboardDetail,
  ApiError,
  CreateDashboardInput
> {
  const queryClient = useQueryClient();
  return useMutation<DashboardDetail, ApiError, CreateDashboardInput>({
    mutationFn: dashboardsApi.createDashboard,
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: dashboardsQueryKeys.dashboards, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export interface SaveDashboardVariables {
  body: string;
  /** The stored body that the edits started from. */
  loaded: string;
}

export function useSaveDashboard(
  name: string,
): UseMutationResult<DashboardValidationMessage[], ApiError, SaveDashboardVariables> {
  const queryClient = useQueryClient();
  return useMutation<DashboardValidationMessage[], ApiError, SaveDashboardVariables>({
    mutationFn: ({ body, loaded }) => dashboardsApi.saveDashboard(name, body, loaded),
    onSuccess: (_, { body }) => {
      // The page shows the saved body at once instead of the old one until the refetch lands
      queryClient.setQueryData<DashboardDetail>(dashboardsQueryKeys.dashboard(name), (current) =>
        current ? { ...current, body } : current,
      );
    },
    // After a refused save too: the page then needs the body that it was refused for
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: dashboardsQueryKeys.dashboard(name) }),
        queryClient.invalidateQueries({ queryKey: dashboardsQueryKeys.dashboards, exact: true }),
      ]);
    },
  });
}

/**
 * The new name's query gets the renamed dashboard; the list refetches. The old name's query is
 * left alone: its page re-renders once before it navigates away, and a removed query would
 * refetch into a 404 there. Renaming keeps the dashboard count.
 */
export function useRenameDashboard(): UseMutationResult<
  DashboardDetail,
  ApiError,
  RenameDashboardInput
> {
  const queryClient = useQueryClient();
  return useMutation<DashboardDetail, ApiError, RenameDashboardInput>({
    mutationFn: dashboardsApi.renameDashboard,
    onSuccess: (dashboard) => {
      queryClient.setQueryData(dashboardsQueryKeys.dashboard(dashboard.name), dashboard);
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({
        queryKey: dashboardsQueryKeys.dashboards,
        exact: true,
      });
    },
  });
}

export function useDeleteDashboards(): UseMutationResult<
  DashboardDeleteResult,
  ApiError,
  string[]
> {
  const queryClient = useQueryClient();
  return useMutation<DashboardDeleteResult, ApiError, string[]>({
    mutationFn: async (names) => {
      const result: DashboardDeleteResult = { succeededNames: [], failures: [] };
      for (const name of names) {
        try {
          await dashboardsApi.deleteDashboard(name);
          result.succeededNames.push(name);
        } catch (error) {
          result.failures.push({
            name,
            error:
              error instanceof ApiError
                ? error
                : new ApiError(
                    0,
                    'UNKNOWN_ERROR',
                    error instanceof Error ? error.message : String(error),
                  ),
          });
        }
      }
      return result;
    },
    // Only the list is refreshed: a deleted dashboard's own page re-renders once before it
    // navigates away, and a removed dashboard query would refetch into a 404 there
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: dashboardsQueryKeys.dashboards, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}
