import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { amplifyQueryKeys, invalidateAmplifyApp } from '../amplify-queries';
import type { AmplifyApp, AmplifyBranch } from '../amplify-types';
import {
  settingsApi,
  type BranchSettingsInput,
  type GeneralSettingsInput,
  type RoleOption,
} from './settings-api';

const ROLE_OPTIONS_KEY = [...amplifyQueryKeys.all, 'role-options'] as const;

export function useUpdateAppSettings(
  appId: string,
): UseMutationResult<AmplifyApp, ApiError, GeneralSettingsInput> {
  const queryClient = useQueryClient();
  return useMutation<AmplifyApp, ApiError, GeneralSettingsInput>({
    mutationFn: (input) => settingsApi.updateApp(appId, input),
    onSuccess: () => invalidateAmplifyApp(queryClient, appId),
  });
}

export interface UpdateBranchVariables {
  branchName: string;
  input: BranchSettingsInput;
}

export function useUpdateBranchSettings(
  appId: string,
): UseMutationResult<AmplifyBranch, ApiError, UpdateBranchVariables> {
  const queryClient = useQueryClient();
  return useMutation<AmplifyBranch, ApiError, UpdateBranchVariables>({
    mutationFn: ({ branchName, input }) => settingsApi.updateBranch(appId, branchName, input),
    onSuccess: () => invalidateAmplifyApp(queryClient, appId),
  });
}

/** Roles from Playground's IAM module. */
export function useRoleOptions(): UseQueryResult<RoleOption[], ApiError> {
  return useQuery<RoleOption[], ApiError>({
    queryKey: ROLE_OPTIONS_KEY,
    queryFn: settingsApi.listRoles,
  });
}
