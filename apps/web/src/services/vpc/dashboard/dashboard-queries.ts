import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { vpcQueryKeys } from '../vpc-query-keys';
import { dashboardApi, type VpcDashboardResources } from './dashboard-api';

export const dashboardQueryKeys = {
  resources: [...vpcQueryKeys.area('dashboard'), 'resources'] as const,
};

export function useDashboardResources(): UseQueryResult<VpcDashboardResources, ApiError> {
  return useQuery<VpcDashboardResources, ApiError>({
    queryKey: dashboardQueryKeys.resources,
    queryFn: dashboardApi.getResources,
  });
}
