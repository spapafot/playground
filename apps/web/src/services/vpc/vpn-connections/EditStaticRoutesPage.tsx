import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { UNCHANGED } from '../components/changed-values';
import { EditResourceForm } from '../components/EditResourceForm';
import { hasSameEntries } from '../components/list-edit';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { vpnConnectionPaths } from '../vpc-paths';
import { StaticPrefixesEditor } from './StaticPrefixesEditor';
import { toStaticRoutes } from './static-prefixes';
import { getNoStaticRoutesReason } from './vpn-connection-actions';
import { STATIC_ROUTES_TITLE } from './vpn-connection-pages';
import type { VpnConnectionDetail } from './vpn-connections-api';
import { useSaveStaticRoutes, useVpnConnection } from './vpn-connections-queries';

function StaticRoutesForm({ connection }: { connection: VpnConnectionDetail }) {
  const { vpnConnectionId: connectionId, staticRoutes } = connection;
  const [previousCidrBlocks] = useState(() =>
    staticRoutes.map((route) => route.destinationCidrBlock),
  );
  const [prefixes, setPrefixes] = useState(previousCidrBlocks);
  return (
    <EditResourceForm
      flashId={`vpc-vpn-static-routes-${connectionId}`}
      update={useSaveStaticRoutes()}
      toInput={() => {
        const cidrBlocks = toStaticRoutes(prefixes);
        if (!cidrBlocks) return null;
        return hasSameEntries(previousCidrBlocks, cidrBlocks)
          ? UNCHANGED
          : { connectionId, cidrBlocks, previousCidrBlocks };
      }}
      successText={`The static routes of VPN connection ${connectionId} were updated.`}
      failureHeader={`Failed to update the static routes of ${connectionId}`}
      returnPath={vpnConnectionPaths.details(connectionId, 'static-routes')}
    >
      {(showErrors) => (
        <Container
          header={
            <Header
              variant="h2"
              description="The networks behind your customer gateway that the connection reaches."
            >
              VPN connection {connectionId}
            </Header>
          }
        >
          <StaticPrefixesEditor
            prefixes={prefixes}
            showErrors={showErrors}
            onChange={setPrefixes}
          />
        </Container>
      )}
    </EditResourceForm>
  );
}

export function EditStaticRoutesPage() {
  const { vpnConnectionId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={vpnConnectionId}
      heading={STATIC_ROUTES_TITLE}
      resourceType="VPN connection"
      query={useVpnConnection(vpnConnectionId)}
      listHref={vpnConnectionPaths.list}
      listTitle="Site-to-Site VPN connections"
    >
      {(connection) => {
        const reason = getNoStaticRoutesReason(connection);
        return reason ? (
          <Alert type="info" header="This connection has no static routes of its own">
            {reason}
          </Alert>
        ) : (
          <StaticRoutesForm connection={connection} />
        );
      }}
    </ResourceDetailLayout>
  );
}
