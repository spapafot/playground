import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';

export type NetworkAclRuleDirection = 'inbound' | 'outbound';

export interface NetworkAclRule {
  ruleNumber: number;
  /** The IP protocol number, or "-1" for all protocols. */
  protocol: string;
  action: 'allow' | 'deny';
  cidrBlock: string | null;
  ipv6CidrBlock: string | null;
  portRange: { from: number; to: number } | null;
  icmp: { type: number; code: number } | null;
}

/** Mirrors NetworkAclSummary of /api/vpc/network-acls. */
export interface NetworkAclSummary {
  networkAclId: string;
  name: string | null;
  vpcId: string | null;
  isDefault: boolean;
  ownerId: string | null;
  subnetIds: string[];
  /** In rule order, the final deny rule last. */
  inboundRules: NetworkAclRule[];
  outboundRules: NetworkAclRule[];
  tags: Ec2Tag[];
}

export interface CreateNetworkAclInput {
  vpcId: string;
  name?: string;
  tags: Ec2Tag[];
}

const NETWORK_ACLS_API_PATH = '/vpc/network-acls';

function aclPath(networkAclId: string): string {
  return `${NETWORK_ACLS_API_PATH}/${encodeURIComponent(networkAclId)}`;
}

export const networkAclsApi = {
  list: async (vpcId?: string): Promise<NetworkAclSummary[]> => {
    const query = vpcId ? `?vpcId=${encodeURIComponent(vpcId)}` : '';
    const body = await request<{ networkAcls: NetworkAclSummary[] }>(
      `${NETWORK_ACLS_API_PATH}${query}`,
    );
    return body.networkAcls;
  },

  get: async (networkAclId: string): Promise<NetworkAclSummary> =>
    (await request<{ networkAcl: NetworkAclSummary }>(aclPath(networkAclId))).networkAcl,

  create: async (input: CreateNetworkAclInput): Promise<NetworkAclSummary> =>
    (
      await request<{ networkAcl: NetworkAclSummary }>(NETWORK_ACLS_API_PATH, {
        method: 'POST',
        body: input,
      })
    ).networkAcl,

  delete: (networkAclId: string): Promise<void> =>
    request<void>(aclPath(networkAclId), { method: 'DELETE' }),

  /** Sends every rule of the direction except the final deny; the API saves the difference. */
  saveRules: (
    networkAclId: string,
    direction: NetworkAclRuleDirection,
    rules: readonly NetworkAclRule[],
  ): Promise<void> =>
    request<void>(`${aclPath(networkAclId)}/rules/${direction}`, {
      method: 'PUT',
      body: { rules },
    }),

  saveSubnetAssociations: (networkAclId: string, subnetIds: readonly string[]): Promise<void> =>
    request<void>(`${aclPath(networkAclId)}/subnet-associations`, {
      method: 'PUT',
      body: { subnetIds },
    }),

  setSubnetNetworkAcl: (subnetId: string, networkAclId: string): Promise<void> =>
    request<void>(`/vpc/subnets/${encodeURIComponent(subnetId)}/network-acl`, {
      method: 'PUT',
      body: { networkAclId },
    }),
};
