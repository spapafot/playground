import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { EditResourceForm } from '../components/EditResourceForm';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { vpnConnectionPaths } from '../vpc-paths';
import {
  hasTunnelErrors,
  toTunnelDraft,
  toTunnelSettings,
  type TunnelDraft,
  validateTunnel,
} from './tunnel-form';
import { TunnelFields } from './TunnelFields';
import { TunnelSelect } from './TunnelSelect';
import { TUNNEL_OPTIONS_TITLE } from './vpn-connection-pages';
import type { VpnConnectionDetail } from './vpn-connections-api';
import { useUpdateVpnTunnel, useVpnConnection } from './vpn-connections-queries';

interface EditedTunnel {
  outsideIpAddress: string;
  tunnelNumber: number;
  draft: TunnelDraft;
}

function TunnelOptionsForm({ connection }: { connection: VpnConnectionDetail }) {
  const { vpnConnectionId: connectionId, insideIpVersion, tunnels } = connection;
  const [edited, setEdited] = useState<EditedTunnel | null>(null);
  const errors = edited ? validateTunnel(edited.draft, insideIpVersion) : {};

  function selectTunnel(address: string): void {
    const index = tunnels.findIndex((tunnel) => tunnel.outsideIpAddress === address);
    const tunnel = tunnels[index];
    if (!tunnel) return;
    setEdited({
      outsideIpAddress: tunnel.outsideIpAddress,
      tunnelNumber: index + 1,
      draft: toTunnelDraft(tunnel.settings),
    });
  }

  return (
    <EditResourceForm
      flashId={`vpc-vpn-tunnel-${connectionId}`}
      update={useUpdateVpnTunnel()}
      toInput={() =>
        edited && !hasTunnelErrors(errors)
          ? {
              connectionId,
              outsideIpAddress: edited.outsideIpAddress,
              settings: toTunnelSettings(edited.draft),
            }
          : null
      }
      successText={`Tunnel ${edited?.outsideIpAddress} of VPN connection ${connectionId} was updated.`}
      failureHeader={`Failed to update tunnel ${edited?.outsideIpAddress}`}
      returnPath={vpnConnectionPaths.details(connectionId)}
    >
      {(showErrors) => [
        <Container
          key="tunnel"
          header={<Header variant="h2">VPN connection {connectionId}</Header>}
        >
          <TunnelSelect
            tunnels={tunnels}
            outsideIpAddress={edited?.outsideIpAddress ?? null}
            showErrors={showErrors}
            onChange={selectTunnel}
          />
        </Container>,
        edited && (
          <Container
            key="options"
            header={<Header variant="h2">Tunnel {edited.tunnelNumber} options</Header>}
          >
            <TunnelFields
              tunnelNumber={edited.tunnelNumber}
              draft={edited.draft}
              insideIpVersion={insideIpVersion}
              errors={showErrors ? errors : {}}
              onChange={(draft) => setEdited({ ...edited, draft })}
            />
          </Container>
        ),
      ]}
    </EditResourceForm>
  );
}

export function ModifyVpnTunnelOptionsPage() {
  const { vpnConnectionId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={vpnConnectionId}
      heading={TUNNEL_OPTIONS_TITLE}
      resourceType="VPN connection"
      query={useVpnConnection(vpnConnectionId)}
      listHref={vpnConnectionPaths.list}
      listTitle="Site-to-Site VPN connections"
    >
      {(connection) => <TunnelOptionsForm connection={connection} />}
    </ResourceDetailLayout>
  );
}
