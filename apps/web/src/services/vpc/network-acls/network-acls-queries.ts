import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useVpcDeletion, useVpcMutation } from '../vpc-mutations';
import { type VpcQueryArea, vpcQueryKeys } from '../vpc-query-keys';
import {
  type NetworkAclRule,
  type NetworkAclRuleDirection,
  networkAclsApi,
  type NetworkAclSummary,
} from './network-acls-api';

/** Subnets show their ACL. */
const CHANGED_AREAS: { vpc: readonly VpcQueryArea[] } = { vpc: ['network-acls', 'subnets'] };

export function useNetworkAcls(vpcId?: string): UseQueryResult<NetworkAclSummary[], ApiError> {
  return useQuery<NetworkAclSummary[], ApiError>({
    queryKey: [...vpcQueryKeys.area('network-acls'), 'list', vpcId ?? 'all'],
    queryFn: () => networkAclsApi.list(vpcId),
  });
}

export function useNetworkAcl(networkAclId: string): UseQueryResult<NetworkAclSummary, ApiError> {
  return useQuery<NetworkAclSummary, ApiError>({
    queryKey: vpcQueryKeys.resource('network-acls', networkAclId),
    queryFn: () => networkAclsApi.get(networkAclId),
    enabled: networkAclId !== '',
  });
}

export function useCreateNetworkAcl() {
  return useVpcMutation(networkAclsApi.create, CHANGED_AREAS);
}

export function useDeleteNetworkAcl() {
  return useVpcDeletion(networkAclsApi.delete, 'network-acls', { vpc: ['subnets'] });
}

export function useSaveNetworkAclRules(networkAclId: string, direction: NetworkAclRuleDirection) {
  return useVpcMutation<void, readonly NetworkAclRule[]>(
    (rules) => networkAclsApi.saveRules(networkAclId, direction, rules),
    CHANGED_AREAS,
  );
}

export function useSaveNetworkAclSubnets(networkAclId: string) {
  return useVpcMutation<void, readonly string[]>(
    (subnetIds) => networkAclsApi.saveSubnetAssociations(networkAclId, subnetIds),
    CHANGED_AREAS,
  );
}

export function useSetSubnetNetworkAcl(subnetId: string) {
  return useVpcMutation<void, string>(
    (networkAclId) => networkAclsApi.setSubnetNetworkAcl(subnetId, networkAclId),
    CHANGED_AREAS,
  );
}
