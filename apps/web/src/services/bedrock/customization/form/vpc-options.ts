import { useQuery } from '@tanstack/react-query';

import { type ApiError, request } from '../../../../api/client';
import { bedrockKeys } from '../../bedrock-queries';

interface VpcOption {
  vpcId: string;
  name: string | null;
  cidrBlock: string | null;
  isDefault: boolean;
}

interface SubnetOption {
  subnetId: string;
  name: string | null;
  vpcId: string | null;
  availabilityZone: string | null;
  cidrBlock: string | null;
}

interface SecurityGroupOption {
  groupId: string;
  groupName: string;
  vpcId: string | null;
}

interface NetworkOptions {
  vpcs: VpcOption[];
  subnets: SubnetOption[];
  securityGroups: SecurityGroupOption[];
}

/** The EC2 service's lookups, cached under this service so that its picker refreshes on its own. */
export function useNetworkOptions() {
  return useQuery<NetworkOptions, ApiError>({
    queryKey: [...bedrockKeys.all, 'network-options'],
    queryFn: async () => {
      const [{ vpcs }, { subnets }, { securityGroups }] = await Promise.all([
        request<Pick<NetworkOptions, 'vpcs'>>('/ec2/network/vpcs'),
        request<Pick<NetworkOptions, 'subnets'>>('/ec2/network/subnets'),
        request<Pick<NetworkOptions, 'securityGroups'>>('/ec2/network/security-groups'),
      ]);
      return { vpcs, subnets, securityGroups };
    },
  });
}
