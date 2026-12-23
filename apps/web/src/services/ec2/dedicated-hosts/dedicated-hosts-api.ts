import { request } from '../../../api/client';
import type { AllocateHostsInput, DedicatedHost, ModifyHostInput } from './dedicated-host-types';

const API_PATH = '/ec2/dedicated-hosts';

function hostPath(hostId: string): string {
  return `${API_PATH}/${encodeURIComponent(hostId)}`;
}

export const dedicatedHostsApi = {
  list: async (): Promise<DedicatedHost[]> =>
    (await request<{ dedicatedHosts: DedicatedHost[] }>(API_PATH)).dedicatedHosts,

  get: async (hostId: string): Promise<DedicatedHost> =>
    (await request<{ dedicatedHost: DedicatedHost }>(hostPath(hostId))).dedicatedHost,

  allocate: async (input: AllocateHostsInput): Promise<string[]> =>
    (await request<{ hostIds: string[] }>(API_PATH, { method: 'POST', body: input })).hostIds,

  modify: (hostId: string, input: ModifyHostInput): Promise<void> =>
    request<void>(hostPath(hostId), { method: 'PATCH', body: input }),

  release: (hostId: string): Promise<void> => request<void>(hostPath(hostId), { method: 'DELETE' }),
};
