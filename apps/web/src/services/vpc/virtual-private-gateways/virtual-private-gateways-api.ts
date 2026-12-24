import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import { createResourceApi } from '../resource-api';

/** Mirrors VirtualPrivateGatewaySummary of /api/vpc/virtual-private-gateways. */
export interface VirtualPrivateGatewaySummary {
  virtualPrivateGatewayId: string;
  name: string | null;
  state: string | null;
  type: string | null;
  vpcId: string | null;
  /** "attaching", "attached", "detaching" or "detached". */
  attachmentState: string;
  amazonSideAsn: number | null;
  tags: Ec2Tag[];
}

export interface CreateVirtualPrivateGatewayInput {
  name?: string;
  amazonSideAsn?: number;
  tags: Ec2Tag[];
}

export interface AttachVirtualPrivateGatewayInput {
  gatewayId: string;
  vpcId: string;
}

const gatewaysApi = createResourceApi<
  VirtualPrivateGatewaySummary,
  CreateVirtualPrivateGatewayInput
>({
  segment: 'virtual-private-gateways',
  singular: 'virtualPrivateGateway',
  plural: 'virtualPrivateGateways',
});

export const virtualPrivateGatewaysApi = {
  ...gatewaysApi,
  attach: ({ gatewayId, vpcId }: AttachVirtualPrivateGatewayInput): Promise<void> =>
    request<void>(`${gatewaysApi.pathOf(gatewayId)}/attachment`, {
      method: 'PUT',
      body: { vpcId },
    }),
  detach: (gatewayId: string): Promise<void> =>
    request<void>(`${gatewaysApi.pathOf(gatewayId)}/attachment`, { method: 'DELETE' }),
};
