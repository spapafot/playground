import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { createResourceQueries } from '../resource-queries';
import { useVpcDeletion, useVpcMutation } from '../vpc-mutations';
import { type VpcQueryArea, vpcQueryKeys } from '../vpc-query-keys';
import {
  type PeeringDnsSettings,
  type PeeringRouteTable,
  peeringConnectionsApi,
} from './peering-connections-api';

const AREA = 'peering-connections';
const CHANGING_STATUSES = new Set(['initiating-request', 'provisioning', 'deleting']);
/** Routes through a connection turn into blackholes, or go with it. */
const OTHER_AREAS: readonly VpcQueryArea[] = ['vpcs', 'route-tables'];

export const {
  useList: usePeeringConnections,
  useOne: usePeeringConnection,
  useCreate: useCreatePeeringConnection,
} = createResourceQueries({
  area: AREA,
  api: peeringConnectionsApi,
  alsoChanges: OTHER_AREAS,
  isChanging: (connection) => CHANGING_STATUSES.has(connection.status ?? ''),
});

export function usePeeringRouteTables(id: string): UseQueryResult<PeeringRouteTable[], ApiError> {
  return useQuery<PeeringRouteTable[], ApiError>({
    queryKey: [...vpcQueryKeys.resource(AREA, id), 'route-tables'],
    queryFn: () => peeringConnectionsApi.listRouteTables(id),
  });
}

export function useAcceptPeeringConnection() {
  return useVpcMutation(peeringConnectionsApi.accept, { vpc: [AREA, ...OTHER_AREAS] });
}

export function useRejectPeeringConnection() {
  return useVpcMutation(peeringConnectionsApi.reject, { vpc: [AREA, ...OTHER_AREAS] });
}

export function useUpdatePeeringDnsSettings(id: string) {
  return useVpcMutation<void, Partial<PeeringDnsSettings>>(
    (settings) => peeringConnectionsApi.updateDnsSettings(id, settings),
    { vpc: [AREA] },
  );
}

export function useDeletePeeringConnection({ deletesRoutes }: { deletesRoutes: boolean }) {
  return useVpcDeletion(
    deletesRoutes ? peeringConnectionsApi.deleteWithRoutes : peeringConnectionsApi.delete,
    AREA,
    { vpc: OTHER_AREAS },
  );
}
