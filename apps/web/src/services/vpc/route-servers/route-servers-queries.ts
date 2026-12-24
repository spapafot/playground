import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import { vpcQueryKeys } from '../vpc-query-keys';
import { routeServersApi } from './route-servers-api';

const AREA = 'route-servers';
const POLL_INTERVAL_MS = 1500;
const CHANGING_STATES: ReadonlySet<string | null> = new Set([
  'pending',
  'modifying',
  'deleting',
  'associating',
  'disassociating',
  'enabling',
  'disabling',
  'resetting',
]);

export const {
  useList: useRouteServers,
  useOne: useRouteServer,
  useCreate: useCreateRouteServer,
  useDelete: useDeleteRouteServer,
} = createResourceQueries({
  area: AREA,
  api: routeServersApi,
  isChanging: ({ state, associationState, persistRoutesState }) =>
    [state, associationState, persistRoutesState].some((part) => CHANGING_STATES.has(part)),
});

/** What one tab of a route server lists; it polls while an entry is changing. */
function useParts<Part extends { state: string | null }>(
  routeServerId: string,
  part: 'endpoints' | 'peers' | 'propagations',
  list: (routeServerId: string) => Promise<Part[]>,
): UseQueryResult<Part[], ApiError> {
  return useQuery<Part[], ApiError>({
    queryKey: [...vpcQueryKeys.resource(AREA, routeServerId), part],
    queryFn: () => list(routeServerId),
    refetchInterval: ({ state }) =>
      state.data?.some((entry) => CHANGING_STATES.has(entry.state)) ? POLL_INTERVAL_MS : false,
  });
}

export function useRouteServerEndpoints(routeServerId: string) {
  return useParts(routeServerId, 'endpoints', routeServersApi.listEndpoints);
}

export function useRouteServerPeers(routeServerId: string) {
  return useParts(routeServerId, 'peers', routeServersApi.listPeers);
}

export function useRouteServerPropagations(routeServerId: string) {
  return useParts(routeServerId, 'propagations', routeServersApi.listPropagations);
}

/** Any change to a route server or to what belongs to it. */
export function useRouteServerChange<Input, Result>(change: (input: Input) => Promise<Result>) {
  return useVpcMutation(change, { vpc: [AREA] });
}
