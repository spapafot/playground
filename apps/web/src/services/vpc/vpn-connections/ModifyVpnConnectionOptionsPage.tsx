import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { EditResourceForm } from '../components/EditResourceForm';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { vpnConnectionPaths } from '../vpc-paths';
import { toNetworkCidrs } from './network-cidrs';
import { NetworkCidrFields } from './NetworkCidrFields';
import { OPTIONS_TITLE } from './vpn-connection-pages';
import type { VpnConnectionDetail } from './vpn-connections-api';
import { useUpdateVpnNetworkCidrs, useVpnConnection } from './vpn-connections-queries';

function OptionsForm({ connection }: { connection: VpnConnectionDetail }) {
  const { vpnConnectionId: connectionId, insideIpVersion } = connection;
  const [draft, setDraft] = useState({
    localNetworkCidr: connection.localNetworkCidr ?? '',
    remoteNetworkCidr: connection.remoteNetworkCidr ?? '',
  });
  return (
    <EditResourceForm
      flashId={`vpc-vpn-options-${connectionId}`}
      update={useUpdateVpnNetworkCidrs()}
      toInput={() => {
        const cidrs = toNetworkCidrs(draft, insideIpVersion);
        return cidrs && { connectionId, ...cidrs };
      }}
      successText={`The options of VPN connection ${connectionId} were updated.`}
      failureHeader={`Failed to update the options of ${connectionId}`}
      returnPath={vpnConnectionPaths.details(connectionId)}
    >
      {(showErrors) => (
        <Container header={<Header variant="h2">VPN connection {connectionId}</Header>}>
          <NetworkCidrFields
            draft={draft}
            insideIpVersion={insideIpVersion}
            showErrors={showErrors}
            onChange={setDraft}
          />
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
