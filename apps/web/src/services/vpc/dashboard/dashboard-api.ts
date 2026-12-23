import { request } from '../../../api/client';

/** The "Resources by Region" counters of GET /api/vpc/dashboard. */
export interface VpcDashboardResources {
  vpcs: number;
  subnets: number;
  routeTables: number;
  internetGateways: number;
  egressOnlyInternetGateways: number;
  dhcpOptionSets: number;
  elasticIps: number;
  natGateways: number;
  endpoints: number;
  instanceConnectEndpoints: number;
  endpointServices: number;
  peeringConnections: number;
  networkAcls: number;
  securityGroups: number;
  customerGateways: number;
  virtualPrivateGateways: number;
  vpnConnections: number;
  runningInstances: number;
}

export const dashboardApi = {
  getResources: async (): Promise<VpcDashboardResources> =>
    (await request<{ resources: VpcDashboardResources }>('/vpc/dashboard')).resources,
};
