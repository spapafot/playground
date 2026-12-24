import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys } from '../ec2-query-keys';
import type {
  AvailabilityZoneSummary,
  SecurityGroupOption,
  SubnetSummary,
  VpcSummary,
} from './ec2-shared-types';
import { networkApi } from './network-api';

export function useVpcs(): UseQueryResult<VpcSummary[], ApiError> {
  return useQuery<VpcSummary[], ApiError>({
    queryKey: ec2QueryKeys.vpcs,
    queryFn: networkApi.listVpcs,
  });
}

/** All subnets, or those of one VPC. */
export function useSubnets(vpcId?: string): UseQueryResult<SubnetSummary[], ApiError> {
  return useQuery<SubnetSummary[], ApiError>({
    queryKey: ec2QueryKeys.subnets(vpcId),
    queryFn: () => networkApi.listSubnets(vpcId),
  });
}

export function useAvailabilityZones(): UseQueryResult<AvailabilityZoneSummary[], ApiError> {
  return useQuery<AvailabilityZoneSummary[], ApiError>({
    queryKey: ec2QueryKeys.availabilityZones,
    queryFn: networkApi.listAvailabilityZones,
  });
}

interface SecurityGroupOptionsScope {
  /**
   * Also the groups of other VPCs that are associated with this one. EC2 network interfaces
   * accept them; security group rules and most other services do not.
   */
  includeAssociated?: boolean;
}

/** The security groups of the pickers, all or those of one VPC. */
export function useSecurityGroupOptions(
  vpcId?: string,
  { includeAssociated = false }: SecurityGroupOptionsScope = {},
): UseQueryResult<SecurityGroupOption[], ApiError> {
  return useQuery<SecurityGroupOption[], ApiError>({
    queryKey: ec2QueryKeys.securityGroupOptions(vpcId),
    queryFn: () => networkApi.listSecurityGroups(vpcId),
    select: (groups) =>
      !vpcId || includeAssociated ? groups : groups.filter((group) => group.vpcId === vpcId),
  });
}
