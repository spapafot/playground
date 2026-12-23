import { useMutation, useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { downloadTextFile } from '../../../utils/download-text-file';
import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import { type VpcQueryArea, vpcQueryKeys } from '../vpc-query-keys';
import {
  type ConnectionOptionsInput,
  type TunnelSettings,
  type VpnConnectionDetail,
  vpnConnectionsApi,
} from './vpn-connections-api';

const AREA = 'vpn-connections';
const POLL_INTERVAL_MS = 1500;
const CHANGING_STATES: ReadonlySet<string | null> = new Set(['pending', 'modifying', 'deleting']);
/** Create VPN connection can make a customer gateway too. */
const CREATED_AREAS: readonly VpcQueryArea[] = ['customer-gateways'];

function isChanging({ state }: { state: string | null }): boolean {
  return CHANGING_STATES.has(state);
}

export const {
  useList: useVpnConnections,
  useCreate: useCreateVpnConnection,
  useDelete: useDeleteVpnConnection,
} = createResourceQueries({
  area: AREA,
  api: vpnConnectionsApi,
  alsoChanges: CREATED_AREAS,
  isChanging,
});

/** A new static route is pending for a moment while its connection stays available. */
function isDetailChanging(connection: VpnConnectionDetail): boolean {
  return isChanging(connection) || connection.staticRoutes.some(isChanging);
}

/** One connection with its tunnels, which the list and its type leave out. */
export function useVpnConnection(connectionId: string) {
  return useQuery<VpnConnectionDetail, ApiError>({
    queryKey: vpcQueryKeys.resource(AREA, connectionId),
    queryFn: () => vpnConnectionsApi.getDetail(connectionId),
    enabled: connectionId !== '',
    refetchInterval: ({ state }) =>
      state.data !== undefined && isDetailChanging(state.data) ? POLL_INTERVAL_MS : false,
  });
}

export function useSaveStaticRoutes() {
  return useVpcMutation(vpnConnectionsApi.saveStaticRoutes, { vpc: [AREA] });
}

export function useUpdateVpnConnectionOptions(connectionId: string) {
  return useVpcMutation(
    (options: ConnectionOptionsInput) => vpnConnectionsApi.updateOptions(connectionId, options),
    { vpc: [AREA] },
  );
}

export function useUpdateVpnTunnel(connectionId: string, outsideIpAddress: string) {
  return useVpcMutation(
    (settings: TunnelSettings) =>
      vpnConnectionsApi.updateTunnel(connectionId, outsideIpAddress, settings),
    { vpc: [AREA] },
  );
}

export function useRenewTunnelCertificate() {
  return useVpcMutation(vpnConnectionsApi.renewTunnelCertificate, { vpc: [AREA] });
}

/** Saves the configuration file. It holds the pre-shared keys, so no query caches it. */
export function useDownloadVpnConfiguration() {
  return useMutation<void, ApiError, string>({
    mutationFn: async (connectionId) => {
      const configuration = await vpnConnectionsApi.getConfiguration(connectionId);
      downloadTextFile(`${connectionId}.xml`, configuration, 'application/xml');
    },
  });
}
