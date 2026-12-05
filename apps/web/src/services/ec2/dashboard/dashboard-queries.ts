import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys } from '../ec2-query-keys';
import { dashboardApi } from './dashboard-api';
import type { AccountAttributes, ResourceCounts } from './dashboard-types';

export const dashboardQueryKeys = {
  resourceCounts: [...ec2QueryKeys.area('dashboard'), 'resource-counts'] as const,
  accountAttributes: [...ec2QueryKeys.area('dashboard'), 'account-attributes'] as const,
};

export function useResourceCounts(): UseQueryResult<ResourceCounts, ApiError> {
  return useQuery<ResourceCounts, ApiError>({
    queryKey: dashboardQueryKeys.resourceCounts,
    queryFn: dashboardApi.getResourceCounts,
  });
}

export function useAccountAttributes(): UseQueryResult<AccountAttributes, ApiError> {
  return useQuery<AccountAttributes, ApiError>({
    queryKey: dashboardQueryKeys.accountAttributes,
    queryFn: dashboardApi.getAccountAttributes,
  });
}
