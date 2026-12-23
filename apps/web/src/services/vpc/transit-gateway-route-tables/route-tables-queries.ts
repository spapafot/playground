import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import { type VpcQueryArea, vpcQueryKeys } from '../vpc-query-keys';
import { routeTablesApi, type TransitGatewayRouteTableDetail } from './route-tables-api';

const AREA = 'transit-gateway-route-tables';
/** The attachments show their association, and the prefix lists where they are used. */
const ENTRY_AREAS: readonly VpcQueryArea[] = [AREA, 'transit-gateway-attachments', 'prefix-lists'];
const POLL_INTERVAL_MS = 1500;
const CHANGING_STATES: ReadonlySet<string | null> = new Set([
  'pending',
  'deleting',
  'associating',
  'disassociating',
  'enabling',
  'disabling',
  'modifying',
]);

const isChanging = ({ state }: { state: string | null }) => CHANGING_STATES.has(state);

function isDetailChanging(table: TransitGatewayRouteTableDetail): boolean {
  return [
    table,
    ...table.associations,
    ...table.propagations,
    ...table.prefixListReferences,
    ...table.routes,
  ].some(isChanging);
}

export const {
  useList: useTransitGatewayRouteTables,
  useCreate: useCreateTransitGatewayRouteTable,
  useDelete: useDeleteTransitGatewayRouteTable,
} = createResourceQueries({ area: AREA, api: routeTablesApi, isChanging });

export function useTransitGatewayRouteTable(id: string) {
  return useQuery<TransitGatewayRouteTableDetail, ApiError>({
    queryKey: vpcQueryKeys.resource(AREA, id),
    queryFn: () => routeTablesApi.getDetail(id),
    enabled: id !== '',
    refetchInterval: ({ state }) =>
      state.data !== undefined && isDetailChanging(state.data) ? POLL_INTERVAL_MS : false,
  });
}

/** A change to an association, a propagation, a route or a reference of a route table. */
export function useRouteTableEntryChange<Input>(change: (input: Input) => Promise<void>) {
  return useVpcMutation(change, { vpc: ENTRY_AREAS });
}
