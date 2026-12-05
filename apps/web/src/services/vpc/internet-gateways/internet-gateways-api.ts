import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';

/** Mirrors InternetGatewaySummary of GET /api/vpc/internet-gateways. */
export interface InternetGatewaySummary {
  internetGatewayId: string;
  name: string | null;
  /** The emulator's "available" attachment is "attached". */
  state: 'attached' | 'detached';
  vpcId: string | null;
  ownerId: string | null;
  tags: Ec2Tag[];
}

export interface CreateInternetGatewayInput {
  name?: string;
  tags: Ec2Tag[];
}

const INTERNET_GATEWAYS_API_PATH = '/vpc/internet-gateways';

function gatewayPath(internetGatewayId: string): string {
  return `${INTERNET_GATEWAYS_API_PATH}/${encodeURIComponent(internetGatewayId)}`;
}

export const internetGatewaysApi = {
  listInternetGateways: async (): Promise<InternetGatewaySummary[]> =>
    (await request<{ internetGateways: InternetGatewaySummary[] }>(INTERNET_GATEWAYS_API_PATH))
      .internetGateways,

  getInternetGateway: async (internetGatewayId: string): Promise<InternetGatewaySummary> =>
    (await request<{ internetGateway: InternetGatewaySummary }>(gatewayPath(internetGatewayId)))
      .internetGateway,

  createInternetGateway: async (
    input: CreateInternetGatewayInput,
  ): Promise<InternetGatewaySummary> =>
    (
      await request<{ internetGateway: InternetGatewaySummary }>(INTERNET_GATEWAYS_API_PATH, {
        method: 'POST',
        body: input,
      })
    ).internetGateway,

  attach: (internetGatewayId: string, vpcId: string): Promise<void> =>
    request<void>(`${gatewayPath(internetGatewayId)}/attachment`, {
      method: 'POST',
      body: { vpcId },
    }),

  /** Detaches the gateway from the VPC it is attached to. */
  detach: (internetGatewayId: string): Promise<void> =>
    request<void>(`${gatewayPath(internetGatewayId)}/attachment`, { method: 'DELETE' }),

  deleteInternetGateway: (internetGatewayId: string): Promise<void> =>
    request<void>(gatewayPath(internetGatewayId), { method: 'DELETE' }),
};
