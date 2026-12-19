import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { serviceRolesQueryKey } from '../../../components/service-role';
import { apigatewayKeys } from '../apigateway-queries';
import type { AccountSettings } from '../apigateway-types';
import { accountApi, type CloudWatchRoleInput } from './account-api';

export function useUpdateCloudWatchRole(): UseMutationResult<
  AccountSettings,
  ApiError,
  CloudWatchRoleInput
> {
  const queryClient = useQueryClient();
  return useMutation<AccountSettings, ApiError, CloudWatchRoleInput>({
    mutationFn: accountApi.updateCloudWatchRole,
    onSuccess: (account) => {
      queryClient.setQueryData(apigatewayKeys.account, account);
      return queryClient.invalidateQueries({ queryKey: serviceRolesQueryKey('apigateway') });
    },
  });
}
