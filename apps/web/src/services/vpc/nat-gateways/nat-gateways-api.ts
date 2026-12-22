import { request } from '../../../api/client';
import type { MetricSeries } from '../../../components/MetricChart';
import type { MetricTimeWindow } from '../../../components/metric-time-range';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import { toMetricDataRequest } from './nat-gateway-metrics';

export type NatConnectivityType = 'public' | 'private';

export interface NatGatewayAddress {
  isPrimary: boolean;
  allocationId: string | null;
  associationId: string | null;
  publicIp: string | null;
  privateIp: string | null;
  networkInterfaceId: string | null;
  status: string | null;
  failureMessage: string | null;
}

/** Mirrors NatGatewaySummary of /api/vpc/nat-gateways. */
export interface NatGatewaySummary {
  natGatewayId: string;
  name: string | null;
  connectivityType: string | null;
  state: string | null;
  failureMessage: string | null;
  vpcId: string | null;
  subnetId: string | null;
  createdAt: string | null;
  deletedAt: string | null;
  /** The primary address first. */
  addresses: NatGatewayAddress[];
  tags: Ec2Tag[];
}

export interface CreateNatGatewayInput {
  name?: string;
  subnetId: string;
  connectivityType: NatConnectivityType;
  allocationId?: string;
  secondaryAllocationIds?: string[];
  privateIpAddress?: string;
  tags: Ec2Tag[];
}

export type AddSecondaryAddressesInput =
  | { allocationIds: string[] }
  | { privateIpAddresses: string[] }
  | { privateIpAddressCount: number };

export type RemoveSecondaryAddressesInput = (
  { associationIds: string[] } | { privateIpAddresses: string[] }
) & { maxDrainDurationSeconds?: number };

const NAT_GATEWAYS_API_PATH = '/vpc/nat-gateways';

function gatewayPath(natGatewayId: string): string {
  return `${NAT_GATEWAYS_API_PATH}/${encodeURIComponent(natGatewayId)}`;
}

export const natGatewaysApi = {
  list: async (): Promise<NatGatewaySummary[]> =>
    (await request<{ natGateways: NatGatewaySummary[] }>(NAT_GATEWAYS_API_PATH)).natGateways,

  get: async (natGatewayId: string): Promise<NatGatewaySummary> =>
    (await request<{ natGateway: NatGatewaySummary }>(gatewayPath(natGatewayId))).natGateway,

  create: async (input: CreateNatGatewayInput): Promise<NatGatewaySummary> =>
    (
      await request<{ natGateway: NatGatewaySummary }>(NAT_GATEWAYS_API_PATH, {
        method: 'POST',
        body: input,
      })
    ).natGateway,

  delete: (natGatewayId: string): Promise<void> =>
    request<void>(gatewayPath(natGatewayId), { method: 'DELETE' }),

  addSecondaryAddresses: (natGatewayId: string, input: AddSecondaryAddressesInput) =>
    request<void>(`${gatewayPath(natGatewayId)}/secondary-addresses`, {
      method: 'POST',
      body: input,
    }),

  removeSecondaryAddresses: (natGatewayId: string, input: RemoveSecondaryAddressesInput) =>
    request<void>(`${gatewayPath(natGatewayId)}/secondary-addresses/removal`, {
      method: 'POST',
      body: input,
    }),

  /** The Monitoring tab's metrics, one series per graph, labelled with the metric's name. */
  getMetrics: async (natGatewayId: string, window: MetricTimeWindow): Promise<MetricSeries[]> =>
    (
      await request<{ results: MetricSeries[] }>('/cloudwatch/metric-data', {
        method: 'POST',
        body: toMetricDataRequest(natGatewayId, window),
      })
    ).results,
};
