import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { lambdaQueryKeys } from '../lambda-queries';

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

/** The EC2 service's lookups, cached under this service so its pickers refresh on their own. */
export function useVpcOptions(): UseQueryResult<VpcOption[], ApiError> {
  return useQuery<VpcOption[], ApiError>({
    queryKey: [...lambdaQueryKeys.all, 'vpc-options'],
    queryFn: async () => (await request<{ vpcs: VpcOption[] }>('/ec2/network/vpcs')).vpcs,
  });
}

export function useSubnetOptions(): UseQueryResult<SubnetOption[], ApiError> {
  return useQuery<SubnetOption[], ApiError>({
    queryKey: [...lambdaQueryKeys.all, 'subnet-options'],
    queryFn: async () =>
      (await request<{ subnets: SubnetOption[] }>('/ec2/network/subnets')).subnets,
  });
}

export function useSecurityGroupOptions(): UseQueryResult<SecurityGroupOption[], ApiError> {
  return useQuery<SecurityGroupOption[], ApiError>({
    queryKey: [...lambdaQueryKeys.all, 'security-group-options'],
    queryFn: async () =>
      (await request<{ securityGroups: SecurityGroupOption[] }>('/ec2/network/security-groups'))
        .securityGroups,
  });
}
