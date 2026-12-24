import Alert from '@cloudscape-design/components/alert';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { changedValues, orUnchanged } from '../components/changed-values';
import { EditResourceForm } from '../components/EditResourceForm';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { peeringConnectionPaths } from '../vpc-paths';
import { useVpc } from '../vpcs/vpcs-queries';
import { EDIT_DNS_TITLE } from './peering-connection-pages';
import type { PeeringConnectionSummary, PeeringDnsSettings } from './peering-connections-api';
import { usePeeringConnection, useUpdatePeeringDnsSettings } from './peering-connections-queries';

function PeeringDnsForm({ connection }: { connection: PeeringConnectionSummary }) {
  const { peeringConnectionId, requester, accepter } = connection;
  const requesterVpc = useVpc(requester.vpcId ?? '');
  const accepterVpc = useVpc(accepter.vpcId ?? '');
  const [opened] = useState<PeeringDnsSettings>({
    requester: requester.allowsRemoteDnsResolution,
    accepter: accepter.allowsRemoteDnsResolution,
  });
  const [settings, setSettings] = useState(opened);
  // The setting is refused while a VPC gives its instances no DNS hostnames
  const vpcsWithoutHostnames = [requesterVpc.data, accepterVpc.data]
    .filter((vpc) => vpc?.dnsHostnames === false)
    .map((vpc) => vpc?.vpcId);
  const isBlocked = vpcsWithoutHostnames.length > 0 && (settings.requester || settings.accepter);
  return (
    <EditResourceForm
      flashId={`vpc-peering-dns-${peeringConnectionId}`}
      update={useUpdatePeeringDnsSettings(peeringConnectionId)}
      toInput={() => (isBlocked ? null : orUnchanged(changedValues(opened, settings)))}
      successText={`The DNS settings of peering connection ${peeringConnectionId} were updated.`}
      failureHeader="Failed to update the DNS settings"
      returnPath={peeringConnectionPaths.details(peeringConnectionId)}
    >
      {() => (
        <Container header={<Header variant="h2">DNS settings</Header>}>
          <SpaceBetween size="m">
            <Checkbox
              checked={settings.requester}
              description={`Public DNS hostnames of ${requester.vpcId} resolve to private addresses for instances in ${accepter.vpcId}.`}
              onChange={({ detail }) =>
                setSettings((current) => ({ ...current, requester: detail.checked }))
              }
            >
              Requester DNS resolution
            </Checkbox>
            <Checkbox
              checked={settings.accepter}
              description={`Public DNS hostnames of ${accepter.vpcId} resolve to private addresses for instances in ${requester.vpcId}.`}
              onChange={({ detail }) =>
                setSettings((current) => ({ ...current, accepter: detail.checked }))
              }
            >
              Accepter DNS resolution
            </Checkbox>
            {isBlocked && (
              <Alert type="warning">
                Turn on DNS hostnames in the settings of {vpcsWithoutHostnames.join(' and ')} first.
              </Alert>
            )}
          </SpaceBetween>
        </Container>
      )}
    </EditResourceForm>
  );
}

export function EditPeeringDnsPage() {
  const { peeringConnectionId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={peeringConnectionId}
      heading={EDIT_DNS_TITLE}
      resourceType="peering connection"
      query={usePeeringConnection(peeringConnectionId)}
      listHref={peeringConnectionPaths.list}
      listTitle="Peering connections"
    >
      {(connection) => <PeeringDnsForm connection={connection} />}
    </ResourceDetailLayout>
  );
}
