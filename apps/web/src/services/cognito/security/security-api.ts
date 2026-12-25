import { request } from '../../../api/client';
import { userPoolApiPath } from '../cognito-queries';
import type {
  LogDestination,
  RiskSettings,
  RiskSettingsChanges,
  ThreatProtectionModes,
  UserActivityLogs,
  WebAclSummary,
} from './security-types';

/** Of a user pool, or of one of its app clients. */
function riskSettingsPath(poolId: string, clientId?: string): string {
  const scope = clientId ? `/app-clients/${encodeURIComponent(clientId)}` : '';
  return `${userPoolApiPath(poolId)}${scope}/risk-settings`;
}

export const securityApi = {
  listWebAcls: async (): Promise<WebAclSummary[]> =>
    (await request<{ webAcls: WebAclSummary[] }>('/cognito/web-acls')).webAcls,

  getWebAcl: async (poolId: string): Promise<WebAclSummary | null> =>
    (await request<{ webAcl: WebAclSummary | null }>(`${userPoolApiPath(poolId)}/web-acl`)).webAcl,

  /** Null takes the web ACL off the user pool. */
  setWebAcl: (poolId: string, webAclArn: string | null) =>
    request<void>(`${userPoolApiPath(poolId)}/web-acl`, { method: 'PUT', body: { webAclArn } }),

  setModes: (poolId: string, modes: Partial<ThreatProtectionModes>) =>
    request<void>(`${userPoolApiPath(poolId)}/threat-protection`, { method: 'PUT', body: modes }),

  /** Null while the user pool or the app client has no settings of its own. */
  getRiskSettings: async (poolId: string, clientId?: string): Promise<RiskSettings | null> =>
    (await request<{ riskSettings: RiskSettings | null }>(riskSettingsPath(poolId, clientId)))
      .riskSettings,

  updateRiskSettings: (poolId: string, changes: RiskSettingsChanges, clientId?: string) =>
    request<void>(riskSettingsPath(poolId, clientId), { method: 'PATCH', body: changes }),

  clearClientRiskSettings: (poolId: string, clientId: string) =>
    request<void>(riskSettingsPath(poolId, clientId), { method: 'DELETE' }),

  getUserActivityLogs: async (poolId: string): Promise<UserActivityLogs> =>
    (
      await request<{ userActivityLogs: UserActivityLogs }>(
        `${userPoolApiPath(poolId)}/user-activity-logs`,
      )
    ).userActivityLogs,

  setUserActivityLogs: (poolId: string, destination: LogDestination | null) =>
    request<void>(`${userPoolApiPath(poolId)}/user-activity-logs`, {
      method: 'PUT',
      body: { destination },
    }),
};
