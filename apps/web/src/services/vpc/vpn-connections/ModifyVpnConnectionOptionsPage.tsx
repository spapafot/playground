import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { changedValues, orUnchanged } from '../components/changed-values';
import { EditResourceForm } from '../components/EditResourceForm';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { vpnConnectionPaths } from '../vpc-paths';
import { toNetworkCidrs } from './network-cidrs';
import { NetworkCidrFields } from './NetworkCidrFields';
import { TunnelBandwidthField } from './TunnelBandwidthField';
import { OPTIONS_TITLE } from './vpn-connection-pages';
import type { TunnelBandwidth, VpnConnectionDetail } from './vpn-connections-api';
import { useUpdateVpnConnectionOptions, useVpnConnection } from './vpn-connections-queries';

function toTunnelBandwidth(value: string | null): TunnelBandwidth {
  return value === 'large' ? 'large' : 'standard';
}

function OptionsForm({ connection }: { connection: VpnConnectionDetail }) {
  const { vpnConnectionId: connectionId, insideIpVersion } = connection;
  const [opened] = useState(() => ({
    cidrs: {
      localNetworkCidr: connection.localNetworkCidr ?? '',
      remoteNetworkCidr: connection.remoteNetworkCidr ?? '',
    },
    tunnelBandwidth: toTunnelBandwidth(connection.tunnelBandwidth),
  }));
  const [cidrs, setCidrs] = useState(opened.cidrs);
  const [tunnelBandwidth, setTunnelBandwidth] = useState(opened.tunnelBandwidth);

  function toInput() {
    const networks = toNetworkCidrs(cidrs, insideIpVersion);
    if (!networks) return null;
    const openedNetworks = toNetworkCidrs(opened.cidrs, insideIpVersion) ?? opened.cidrs;
    return orUnchanged(
      changedValues(
        { ...openedNetworks, tunnelBandwidth: opened.tunnelBandwidth },
        { ...networks, tunnelBandwidth },
      ),
    );
  }

  return (
    <EditResourceForm
      flashId={`vpc-vpn-options-${connectionId}`}
      update={useUpdateVpnConnectionOptions(connectionId)}
      toInput={toInput}
      successText={`The options of VPN connection ${connectionId} were updated.`}
      failureHeader={`Failed to update the options of ${connectionId}`}
      returnPath={vpnConnectionPaths.details(connectionId)}
    >
      {(showErrors) => (
        <Container header={<Header variant="h2">VPN connection {connectionId}</Header>}>
          <SpaceBetween size="l">
            <NetworkCidrFields
              draft={cidrs}
              insideIpVersion={insideIpVersion}
              showErrors={showErrors}
              onChange={setCidrs}
            />
            {connection.transitGatewayId && (
              <TunnelBandwidthField value={tunnelBandwidth} onChange={setTunnelBandwidth} />
            )}
          </SpaceBetween>
        </Container>
      )}
    </EditResourceForm>
  );
}

export function ModifyVpnConnectionOptionsPage() {
  const { vpnConnectionId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={vpnConnectionId}
      heading={OPTIONS_TITLE}
      resourceType="VPN connection"
      query={useVpnConnection(vpnConnectionId)}
      listHref={vpnConnectionPaths.list}
      listTitle="Site-to-Site VPN connections"
    >
      {(connection) => <OptionsForm connection={connection} />}
    </ResourceDetailLayout>
  );
}
