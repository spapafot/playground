import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import { vpcQueryKeys } from '../vpc-query-keys';
import { clientVpnApi } from './client-vpn-api';

const AREA = 'client-vpn-endpoints';
const POLL_INTERVAL_MS = 1500;
const CHANGING_STATES: ReadonlySet<string | null> = new Set([
  'associating',
  'disassociating',
  'creating',
  'deleting',
  'authorizing',
  'revoking',
]);

const isChanging = ({ state }: { state: string | null }) => CHANGING_STATES.has(state);

export const {
  useList: useClientVpnEndpoints,
  useOne: useClientVpnEndpoint,
  useCreate: useCreateClientVpnEndpoint,
  useDelete: useDeleteClientVpnEndpoint,
} = createResourceQueries({ area: AREA, api: clientVpnApi, isChanging });

/** What one tab of an endpoint lists; it polls while an entry is changing. */
function useParts<Part extends { state: string | null }>(
  endpointId: string,
  part: 'target-networks' | 'routes' | 'authorization-rules',
  list: (endpointId: string) => Promise<Part[]>,
): UseQueryResult<Part[], ApiError> {
  return useQuery<Part[], ApiError>({
    queryKey: [...vpcQueryKeys.resource(AREA, endpointId), part],
    queryFn: () => list(endpointId),
    refetchInterval: ({ state }) => (state.data?.some(isChanging) ? POLL_INTERVAL_MS : false),
  });
}

export function useTargetNetworks(endpointId: string) {
  return useParts(endpointId, 'target-networks', clientVpnApi.listTargetNetworks);
}

export function useClientVpnRoutes(endpointId: string) {
  return useParts(endpointId, 'routes', clientVpnApi.listRoutes);
}

export function useAuthorizationRules(endpointId: string) {
  return useParts(endpointId, 'authorization-rules', clientVpnApi.listRules);
}

/** Any change to an endpoint or to what belongs to it. */
export function useClientVpnChange<Input>(change: (input: Input) => Promise<void>) {
  return useVpcMutation(change, { vpc: [AREA] });
}
