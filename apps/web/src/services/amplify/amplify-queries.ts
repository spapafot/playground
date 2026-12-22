import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { refreshAfterDelete } from '../../api/remove-queries-once-unused';
import { amplifyApi } from './amplify-api';
import type { AmplifyApp, AmplifyBranch, CreateAppInput, CreateBranchInput } from './amplify-types';

/**
 * Every Amplify query key starts with ['amplify']. Areas key their own data under an app:
 * ['amplify', 'apps', <app id>, '<area data>', ...], so invalidating an app refreshes it all.
 */
export const amplifyQueryKeys = {
  all: ['amplify'] as const,
  apps: ['amplify', 'apps'] as const,
  appList: ['amplify', 'apps', 'list'] as const,
  app: (appId: string) => ['amplify', 'apps', appId] as const,
  branches: (appId: string) => ['amplify', 'apps', appId, 'branches'] as const,
  branch: (appId: string, branchName: string) =>
    ['amplify', 'apps', appId, 'branches', branchName] as const,
};

export function useAmplifyApps(): UseQueryResult<AmplifyApp[], ApiError> {
  return useQuery<AmplifyApp[], ApiError>({
    queryKey: amplifyQueryKeys.appList,
    queryFn: amplifyApi.listApps,
  });
}

export function useAmplifyApp(appId: string): UseQueryResult<AmplifyApp, ApiError> {
  return useQuery<AmplifyApp, ApiError>({
    queryKey: amplifyQueryKeys.app(appId),
    queryFn: () => amplifyApi.getApp(appId),
  });
}

export function useAmplifyBranches(appId: string): UseQueryResult<AmplifyBranch[], ApiError> {
  return useQuery<AmplifyBranch[], ApiError>({
    queryKey: amplifyQueryKeys.branches(appId),
    queryFn: () => amplifyApi.listBranches(appId),
  });
}

export function useAmplifyBranch(
  appId: string,
  branchName: string,
): UseQueryResult<AmplifyBranch, ApiError> {
  return useQuery<AmplifyBranch, ApiError>({
    queryKey: amplifyQueryKeys.branch(appId, branchName),
    queryFn: () => amplifyApi.getBranch(appId, branchName),
  });
}

/** Refreshes the app list, one app with everything under it, and the dashboard counts. */
export async function invalidateAmplifyApp(
  queryClient: QueryClient,
  appId?: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: appId ? amplifyQueryKeys.app(appId) : amplifyQueryKeys.apps,
    }),
    queryClient.invalidateQueries({ queryKey: amplifyQueryKeys.appList }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

export function useCreateAmplifyApp(): UseMutationResult<AmplifyApp, ApiError, CreateAppInput> {
  const queryClient = useQueryClient();
  return useMutation<AmplifyApp, ApiError, CreateAppInput>({
    mutationFn: amplifyApi.createApp,
    onSuccess: () => invalidateAmplifyApp(queryClient),
  });
}

export function useDeleteAmplifyApp(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: amplifyApi.deleteApp,
    onSuccess: (_result, appId) =>
      refreshAfterDelete(queryClient, amplifyQueryKeys.app(appId), [
        amplifyQueryKeys.apps,
        queryKeys.services,
      ]),
  });
}

export function useCreateAmplifyBranch(
  appId: string,
): UseMutationResult<AmplifyBranch, ApiError, CreateBranchInput> {
  const queryClient = useQueryClient();
  return useMutation<AmplifyBranch, ApiError, CreateBranchInput>({
    mutationFn: (input) => amplifyApi.createBranch(appId, input),
    onSuccess: () => invalidateAmplifyApp(queryClient, appId),
  });
}

export function useDeleteAmplifyBranch(appId: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (branchName) => amplifyApi.deleteBranch(appId, branchName),
    onSuccess: () => invalidateAmplifyApp(queryClient, appId),
  });
}
