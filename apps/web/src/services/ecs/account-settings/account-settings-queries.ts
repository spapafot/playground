import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import {
  accountSettingsApi,
  type AccountSettingChange,
  type AccountSettingsView,
} from './account-settings-api';

export const accountSettingsQueryKey = ['ecs', 'account-settings'] as const;

export function useAccountSettings(): UseQueryResult<AccountSettingsView, ApiError> {
  return useQuery<AccountSettingsView, ApiError>({
    queryKey: accountSettingsQueryKey,
    queryFn: accountSettingsApi.get,
  });
}

export function useUpdateAccountSettings(): UseMutationResult<
  void,
  ApiError,
  AccountSettingChange[]
> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, AccountSettingChange[]>({
    mutationFn: accountSettingsApi.update,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: accountSettingsQueryKey }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]),
  });
}
