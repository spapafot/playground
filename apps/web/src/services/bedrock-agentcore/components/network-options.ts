import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { agentCoreKeys } from '../agentcore-queries';

export interface VpcOption {
  vpcId: string;
  name: string | null;
  cidrBlock: string | null;
  isDefault: boolean;
}

export interface SubnetOption {
  subnetId: string;
  name: string | null;
  vpcId: string | null;
  availabilityZone: string | null;
  cidrBlock: string | null;
}

export interface SecurityGroupOption {
  groupId: string;
  groupName: string;
  vpcId: string | null;
}

export interface NetworkOptions {
  vpcs: VpcOption[];
  subnets: SubnetOption[];
  securityGroups: SecurityGroupOption[];
}

async function listNetworkOptions(): Promise<NetworkOptions> {
  const [{ vpcs }, { subnets }, { securityGroups }] = await Promise.all([
    request<Pick<NetworkOptions, 'vpcs'>>('/ec2/network/vpcs'),
    request<Pick<NetworkOptions, 'subnets'>>('/ec2/network/subnets'),
    request<Pick<NetworkOptions, 'securityGroups'>>('/ec2/network/security-groups'),
  ]);
  return { vpcs, subnets, securityGroups };
}

/** The lookups of the EC2 service, kept under AgentCore's own keys. */
export function useNetworkOptions(): UseQueryResult<NetworkOptions, ApiError> {
  return useQuery<NetworkOptions, ApiError>({
    queryKey: agentCoreKeys.network,
    queryFn: listNetworkOptions,
  });
}
