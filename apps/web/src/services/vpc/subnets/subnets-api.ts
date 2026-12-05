import { request } from '../../../api/client';
import type {
  CreateSubnetsInput,
  CreateSubnetsResult,
  SubnetSettingsInput,
  SubnetSummary,
} from './subnet-types';

const SUBNETS_API_PATH = '/vpc/subnets';

function subnetPath(subnetId: string): string {
  return `${SUBNETS_API_PATH}/${encodeURIComponent(subnetId)}`;
}

export const subnetsApi = {
  listSubnets: async (vpcId?: string): Promise<SubnetSummary[]> => {
    const query = vpcId ? `?vpcId=${encodeURIComponent(vpcId)}` : '';
    return (await request<{ subnets: SubnetSummary[] }>(`${SUBNETS_API_PATH}${query}`)).subnets;
  },

  getSubnet: async (subnetId: string): Promise<SubnetSummary> =>
    (await request<{ subnet: SubnetSummary }>(subnetPath(subnetId))).subnet,

  /** Creates the subnets in order; `failure` names the one that stopped the run. */
  createSubnets: (input: CreateSubnetsInput): Promise<CreateSubnetsResult> =>
    request<CreateSubnetsResult>(SUBNETS_API_PATH, { method: 'POST', body: input }),

  updateSettings: (subnetId: string, settings: SubnetSettingsInput): Promise<void> =>
    request<void>(`${subnetPath(subnetId)}/settings`, { method: 'PATCH', body: settings }),

  setRouteTable: (subnetId: string, routeTableId: string): Promise<void> =>
    request<void>(`${subnetPath(subnetId)}/route-table`, {
      method: 'PUT',
      body: { routeTableId },
    }),

  deleteSubnet: (subnetId: string): Promise<void> =>
    request<void>(subnetPath(subnetId), { method: 'DELETE' }),
};
