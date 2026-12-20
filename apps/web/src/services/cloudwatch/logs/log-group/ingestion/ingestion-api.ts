import { request } from '../../../../../api/client';
import { logGroupApiPath } from '../../logs-api';

export interface SyslogConfiguration {
  vpcEndpointId: string;
  sourceType: string;
  createdAt: string | null;
}

export interface VpcEndpointSummary {
  id: string;
  name: string | null;
  serviceName: string;
  type: string;
  vpcId: string;
  state: string;
}

function syslogPath(logGroupName: string): string {
  return `${logGroupApiPath(logGroupName)}/syslog-configurations`;
}

export const ingestionApi = {
  setBearerTokenAuthentication: (logGroupName: string, enabled: boolean) =>
    request<void>(`${logGroupApiPath(logGroupName)}/bearer-token-authentication`, {
      method: 'PUT',
      body: { enabled },
    }),
  listSyslogConfigurations: async (logGroupName: string) =>
    (await request<{ syslogConfigurations: SyslogConfiguration[] }>(syslogPath(logGroupName)))
      .syslogConfigurations,
  addSyslogConfiguration: (logGroupName: string, vpcEndpointId: string) =>
    request<void>(syslogPath(logGroupName), { method: 'POST', body: { vpcEndpointId } }),
  removeSyslogConfiguration: (logGroupName: string, vpcEndpointId: string) =>
    request<void>(`${syslogPath(logGroupName)}/${encodeURIComponent(vpcEndpointId)}`, {
      method: 'DELETE',
    }),
  listVpcEndpoints: async () =>
    (await request<{ vpcEndpoints: VpcEndpointSummary[] }>('/cloudwatch/vpc-endpoints'))
      .vpcEndpoints,
};
