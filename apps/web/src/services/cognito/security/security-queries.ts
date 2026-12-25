import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { cognitoKeys } from '../cognito-queries';
import { securityApi } from './security-api';
import type { RiskSettings, UserActivityLogs, WebAclSummary } from './security-types';

/** Under the pool's key, so a save that refreshes the pool refreshes these too. */
export const securityKeys = {
  webAcls: [...cognitoKeys.all, 'web-acls'] as const,
  webAcl: (poolId: string) => cognitoKeys.poolPart(poolId, 'web-acl'),
  riskSettings: (poolId: string, clientId = '') =>
    cognitoKeys.poolPart(poolId, 'risk-settings', clientId),
  userActivityLogs: (poolId: string) => cognitoKeys.poolPart(poolId, 'user-activity-logs'),
};

export function useWebAcls(): UseQueryResult<WebAclSummary[], ApiError> {
  return useQuery<WebAclSummary[], ApiError>({
    queryKey: securityKeys.webAcls,
    queryFn: securityApi.listWebAcls,
  });
}

export function useWebAcl(poolId: string): UseQueryResult<WebAclSummary | null, ApiError> {
  return useQuery<WebAclSummary | null, ApiError>({
    queryKey: securityKeys.webAcl(poolId),
    queryFn: () => securityApi.getWebAcl(poolId),
  });
}

export function useRiskSettings(
  poolId: string,
  clientId?: string,
): UseQueryResult<RiskSettings | null, ApiError> {
  return useQuery<RiskSettings | null, ApiError>({
    queryKey: securityKeys.riskSettings(poolId, clientId),
    queryFn: () => securityApi.getRiskSettings(poolId, clientId),
  });
}

export function useUserActivityLogs(poolId: string): UseQueryResult<UserActivityLogs, ApiError> {
  return useQuery<UserActivityLogs, ApiError>({
    queryKey: securityKeys.userActivityLogs(poolId),
    queryFn: () => securityApi.getUserActivityLogs(poolId),
  });
}
