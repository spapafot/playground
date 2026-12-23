import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { EditResourceForm } from '../components/EditResourceForm';
import { isGone } from '../components/gone-resource';
import { LookupSelect } from '../components/LookupSelect';
import { NameTagField, TagsContainer } from '../components/NameAndTagsFields';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { useNameAndTags } from '../components/use-name-and-tags';
import { formatIdWithName } from '../vpc-format';
import { routeServerPaths } from '../vpc-paths';
import { LIVENESS_LABELS } from './liveness-detection';
import {
  NEW_PEER,
  parseIpv4Address,
  PEER_ADDRESS_ERROR,
  type PeerDraft,
  toPeerSettings,
} from './route-server-form';
import { CREATE_PEER_TITLE, NO_ENDPOINT_REASON, PEERS_TAB } from './route-server-pages';
import { type LivenessDetection, routeServersApi } from './route-servers-api';
import {
  useRouteServer,
  useRouteServerChange,
  useRouteServerEndpoints,
} from './route-servers-queries';
import { AsnField } from './RouteServerFields';

const ENDPOINT_CONTROL_ID = 'route-server-peer-endpoint';

interface PeerFieldsProps {
  routeServerId: string;
  draft: PeerDraft;
  showErrors: boolean;
  onChange: (changes: Partial<PeerDraft>) => void;
}

function PeerFields({ routeServerId, draft, showErrors, onChange }: PeerFieldsProps) {
  const endpoints = useRouteServerEndpoints(routeServerId);
  const isEndpointMissing = showErrors && draft.endpointId === null;
  return (
    <SpaceBetween size="l">
      <FormField
        label="Route server endpoint ID"
        controlId={ENDPOINT_CONTROL_ID}
        errorText={isEndpointMissing ? 'Select a route server endpoint.' : undefined}
      >
        <LookupSelect
          controlId={ENDPOINT_CONTROL_ID}
          lookup={endpoints}
          options={(endpoints.data ?? [])
            .filter((endpoint) => !isGone(endpoint))
            .map(({ endpointId, name, networkInterfaceAddress }) => ({
              value: endpointId,
              label: formatIdWithName(endpointId, name),
              description: networkInterfaceAddress ?? undefined,
            }))}
          selectedValue={draft.endpointId}
          onChange={(endpointId) => onChange({ endpointId })}
          resourceLabel="route server endpoints"
          placeholder="Select a route server endpoint"
          invalid={isEndpointMissing}
        />
      </FormField>
      <FormField
        label="Peer address"
        description="The IPv4 address of the appliance. The endpoint must be able to reach it."
        errorText={
          showErrors && parseIpv4Address(draft.peerAddress) === null
            ? PEER_ADDRESS_ERROR
            : undefined
        }
      >
        <Input
          value={draft.peerAddress}
          placeholder="10.0.1.50"
          onChange={({ detail }) => onChange({ peerAddress: detail.value })}
        />
      </FormField>
      <AsnField
        label="Peer ASN"
        value={draft.peerAsn}
        placeholder="65002"
        showErrors={showErrors}
        onChange={(peerAsn) => onChange({ peerAsn })}
      />
      <FormField label="Peer liveness detection">
        <RadioGroup
          value={draft.livenessDetection}
          items={[
            {
              value: 'bgp-keepalive',
              label: LIVENESS_LABELS['bgp-keepalive'],
              description: 'The keepalive messages of BGP.',
            },
            {
              value: 'bfd',
              label: LIVENESS_LABELS.bfd,
              description: 'Bidirectional Forwarding Detection, which notices a failure sooner.',
            },
          ]}
          onChange={({ detail }) =>
            onChange({ livenessDetection: detail.value as LivenessDetection })
          }
        />
      </FormField>
    </SpaceBetween>
  );
}

function PeerForm({ routeServerId }: { routeServerId: string }) {
  const nameAndTags = useNameAndTags();
  const [draft, setDraft] = useState(NEW_PEER);
  type PeerInput = Parameters<typeof routeServersApi.createPeer>[1];

  function toInput(): PeerInput | null {
    const settings = toPeerSettings(draft);
    return settings && nameAndTags.isValid ? { ...nameAndTags.toInput(), ...settings } : null;
  }

  return (
    <EditResourceForm
      flashId={`vpc-create-route-server-peer-${routeServerId}`}
      update={useRouteServerChange((input: PeerInput) =>
        routeServersApi.createPeer(routeServerId, input),
      )}
      toInput={toInput}
      successText="The route server peer was created."
      failureHeader="Failed to create route server peer"
      returnPath={routeServerPaths.details(routeServerId, PEERS_TAB)}
      submitLabel={CREATE_PEER_TITLE}
    >
      {(showErrors) => [
        <Container key="details" header={<Header variant="h2">Details</Header>}>
          <SpaceBetween size="l">
            <NameTagField
              form={nameAndTags}
              showErrors={showErrors}
              placeholder="my-route-server-peer-01"
            />
            <PeerFields
              routeServerId={routeServerId}
              draft={draft}
              showErrors={showErrors}
              onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
            />
          </SpaceBetween>
        </Container>,
        <TagsContainer key="tags" form={nameAndTags} showErrors={showErrors} />,
      ]}
    </EditResourceForm>
  );
}

export function CreateRouteServerPeerPage() {
  const { routeServerId = '' } = useParams();
  const endpoints = useRouteServerEndpoints(routeServerId);
  const hasNoEndpoint = endpoints.data?.every(isGone) ?? false;
  return (
    <ResourceDetailLayout
      id={routeServerId}
      heading={CREATE_PEER_TITLE}
      resourceType="route server"
      query={useRouteServer(routeServerId)}
      listHref={routeServerPaths.list}
      listTitle="Route servers"
    >
      {() =>
        hasNoEndpoint ? (
          <Alert type="info">{NO_ENDPOINT_REASON}</Alert>
        ) : (
          <PeerForm routeServerId={routeServerId} />
        )
      }
    </ResourceDetailLayout>
  );
}
