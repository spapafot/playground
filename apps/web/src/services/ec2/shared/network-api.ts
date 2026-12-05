import { request } from '../../../api/client';
import type {
  AvailabilityZoneSummary,
  SecurityGroupOption,
  SubnetSummary,
  VpcSummary,
} from './ec2-shared-types';

const NETWORK_API_PATH = '/ec2/network';

function vpcQuery(vpcId: string | undefined): string {
  return vpcId ? `?vpcId=${encodeURIComponent(vpcId)}` : '';
}

export const networkApi = {
  listVpcs: async (): Promise<VpcSummary[]> =>
    (await request<{ vpcs: VpcSummary[] }>(`${NETWORK_API_PATH}/vpcs`)).vpcs,

  listSubnets: async (vpcId?: string): Promise<SubnetSummary[]> =>
    (await request<{ subnets: SubnetSummary[] }>(`${NETWORK_API_PATH}/subnets${vpcQuery(vpcId)}`))
      .subnets,

  listAvailabilityZones: async (): Promise<AvailabilityZoneSummary[]> =>
    (
      await request<{ availabilityZones: AvailabilityZoneSummary[] }>(
        `${NETWORK_API_PATH}/availability-zones`,
      )
    ).availabilityZones,

  listSecurityGroups: async (vpcId?: string): Promise<SecurityGroupOption[]> =>
    (
      await request<{ securityGroups: SecurityGroupOption[] }>(
        `${NETWORK_API_PATH}/security-groups${vpcQuery(vpcId)}`,
      )
    ).securityGroups,
};
