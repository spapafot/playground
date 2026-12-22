import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { MetricSeries } from '../../../components/MetricChart';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../../components/metric-time-range';
import type { Ec2QueryArea } from '../../ec2/ec2-query-keys';
import { useVpcMutation } from '../vpc-mutations';
import { type VpcQueryArea, vpcQueryKeys } from '../vpc-query-keys';
import {
  type AddSecondaryAddressesInput,
  type NatGatewaySummary,
  natGatewaysApi,
  type RemoveSecondaryAddressesInput,
} from './nat-gateways-api';

const POLL_INTERVAL_MS = 1500;
const CHANGING_STATES = new Set(['pending', 'deleting']);
const CHANGING_ADDRESS_STATUSES = new Set([
  'assigning',
  'unassigning',
  'associating',
  'disassociating',
]);

/** A gateway shows in the resource map and as a route target, and it uses EC2's addresses. */
const CHANGED_AREAS: { vpc: readonly VpcQueryArea[]; ec2: readonly Ec2QueryArea[] } = {
  vpc: ['nat-gateways', 'vpcs', 'route-tables'],
  ec2: ['elastic-ips', 'network-interfaces'],
};

/** Whether an address is still being added or drained. */
export function isAddressChanging(status: string | null): boolean {
  return CHANGING_ADDRESS_STATUSES.has(status ?? '');
}

function isChanging(gateway: NatGatewaySummary): boolean {
  return (
    CHANGING_STATES.has(gateway.state ?? '') ||
    gateway.addresses.some((address) => isAddressChanging(address.status))
  );
}

export function useNatGateways(): UseQueryResult<NatGatewaySummary[], ApiError> {
  return useQuery<NatGatewaySummary[], ApiError>({
    queryKey: [...vpcQueryKeys.area('nat-gateways'), 'list'],
    queryFn: natGatewaysApi.list,
    refetchInterval: (query) => (query.state.data?.some(isChanging) ? POLL_INTERVAL_MS : false),
  });
}

export function useNatGateway(natGatewayId: string): UseQueryResult<NatGatewaySummary, ApiError> {
  return useQuery<NatGatewaySummary, ApiError>({
    queryKey: vpcQueryKeys.resource('nat-gateways', natGatewayId),
    queryFn: () => natGatewaysApi.get(natGatewayId),
    refetchInterval: (query) =>
      query.state.data && isChanging(query.state.data) ? POLL_INTERVAL_MS : false,
  });
}

export interface NatGatewayMetrics {
  /** The window the metrics were read for, so the graphs' time axis matches the data. */
  window: MetricTimeWindow;
  series: MetricSeries[];
}

/** The Monitoring tab's metrics; the window ends at the moment of each fetch. */
export function useNatGatewayMetrics(
  natGatewayId: string,
  range: MetricTimeRangeId,
): UseQueryResult<NatGatewayMetrics, ApiError> {
  return useQuery<NatGatewayMetrics, ApiError>({
    queryKey: [...vpcQueryKeys.resource('nat-gateways', natGatewayId), 'metrics', range],
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, series: await natGatewaysApi.getMetrics(natGatewayId, window) };
    },
  });
}

export function useCreateNatGateway() {
  return useVpcMutation(natGatewaysApi.create, CHANGED_AREAS);
}

/** A deleted gateway stays listed as "Deleted" for a while, so its own queries stay valid. */
export function useDeleteNatGateway() {
  return useVpcMutation<void, string>(natGatewaysApi.delete, CHANGED_AREAS);
}

/** One save either adds or removes: a gateway takes no new address while one is draining. */
export type SecondaryAddressChange =
  { add: AddSecondaryAddressesInput } | { remove: RemoveSecondaryAddressesInput };

export function useChangeSecondaryAddresses(natGatewayId: string) {
  return useVpcMutation<void, SecondaryAddressChange>(
    (change) =>
      'add' in change
        ? natGatewaysApi.addSecondaryAddresses(natGatewayId, change.add)
        : natGatewaysApi.removeSecondaryAddresses(natGatewayId, change.remove),
    CHANGED_AREAS,
  );
}
