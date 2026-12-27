import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { getGoneReason } from '../components/gone-resource';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { useFormFlash } from '../../../shell/use-form-flash';
import { vpnConnectionPaths } from '../vpc-paths';
import { RenewTunnelCertificateDialog } from './RenewTunnelCertificateDialog';
import {
  OPTIONS_SEGMENT,
  OPTIONS_TITLE,
  STATIC_ROUTES_SEGMENT,
  STATIC_ROUTES_TITLE,
  TUNNEL_OPTIONS_SEGMENT,
  TUNNEL_OPTIONS_TITLE,
} from './vpn-connection-pages';
import type { VpnConnectionSummary } from './vpn-connections-api';
import { useDeleteVpnConnection, useDownloadVpnConfiguration } from './vpn-connections-queries';

/** Why a connection has no static routes of its own, or undefined when it has. */
export function getNoStaticRoutesReason(connection: VpnConnectionSummary): string | undefined {
  if (!connection.staticRoutesOnly) return 'The connection uses dynamic routing.';
  return connection.transitGatewayId
    ? 'The routes are in the route tables of the transit gateway.'
    : undefined;
}

/** A device with dynamic routing needs the ASN that the emulator leaves out. */
function downloadedText(connectionId: string, transitGatewayId: string | null): string {
  const text = `The configuration of ${connectionId} was downloaded.`;
  return transitGatewayId
    ? `${text} The emulator leaves the ASN of the AWS side empty in it. Enter the ASN of ${transitGatewayId} there.`
    : text;
}

interface DeleteVpnConnectionModalProps {
  connectionId: string;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function DeleteVpnConnectionModal({
  connectionId,
  onDismiss,
  onDeleted,
}: DeleteVpnConnectionModalProps) {
  return (
    <DeleteResourceModal
      resourceType="VPN connection"
      name={connectionId}
      deletion={useDeleteVpnConnection()}
      variables={connectionId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      Its tunnels and static routes are deleted too. Both gateways stay.
    </DeleteResourceModal>
  );
}

export function useVpnConnectionActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<VpnConnectionSummary>> {
  const navigate = useNavigate();
  const download = useDownloadVpnConfiguration();
  const flash = useFormFlash('vpc-vpn-configuration');
  const openPage = (segment: string) => (connection: VpnConnectionSummary) =>
    navigate(vpnConnectionPaths.subpage(connection.vpnConnectionId, segment));
  return [
    {
      id: 'download-configuration',
      text: 'Download configuration',
      getDisabledReason: getGoneReason,
      onSelect: ({ vpnConnectionId, transitGatewayId }) =>
        download.mutate(vpnConnectionId, {
          onSuccess: () => flash.reportSuccess(downloadedText(vpnConnectionId, transitGatewayId)),
          onError: (error) =>
            flash.reportFailure(
              error,
              `Failed to download the configuration of ${vpnConnectionId}`,
            ),
        }),
    },
    {
      id: 'edit-static-routes',
      text: STATIC_ROUTES_TITLE,
      getDisabledReason: (connection) =>
        getGoneReason(connection) ?? getNoStaticRoutesReason(connection),
      onSelect: openPage(STATIC_ROUTES_SEGMENT),
    },
    {
      id: 'modify-options',
      text: OPTIONS_TITLE,
      getDisabledReason: getGoneReason,
      onSelect: openPage(OPTIONS_SEGMENT),
    },
    {
      id: 'modify-tunnel-options',
      text: TUNNEL_OPTIONS_TITLE,
      getDisabledReason: getGoneReason,
      onSelect: openPage(TUNNEL_OPTIONS_SEGMENT),
    },
    {
      id: 'modify-tunnel-certificate',
      text: 'Modify VPN tunnel certificate',
      getDisabledReason: (connection) =>
        getGoneReason(connection) ??
        (connection.usesCertificate ? undefined : 'The tunnels use pre-shared keys.'),
      renderDialog: (connection, close) => (
        <RenewTunnelCertificateDialog connectionId={connection.vpnConnectionId} onDismiss={close} />
      ),
    },
    {
      ...manageTagsAction<VpnConnectionSummary>(
        (connection) => connection.vpnConnectionId,
        ['vpn-connections'],
      ),
      getDisabledReason: getGoneReason,
    },
    {
      id: 'delete',
      text: 'Delete VPN connection',
      getDisabledReason: getGoneReason,
      renderDialog: (connection, close) => (
        <DeleteVpnConnectionModal
          connectionId={connection.vpnConnectionId}
          onDismiss={close}
          onDeleted={onDeleted}
        />
      ),
    },
  ];
}
