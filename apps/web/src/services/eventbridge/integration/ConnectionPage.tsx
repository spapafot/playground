import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { secretsManagerPaths } from '../../secretsmanager/secretsmanager-paths';
import { DetailPairs } from '../components/DetailPairs';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { AUTHORIZATION_TYPE_LABELS } from './connection-form-model';
import {
  PARAMETER_LOCATION_LABELS,
  PARAMETER_LOCATIONS,
  type ParameterLocation,
} from './connection-form-model';
import { DeauthorizeConnectionModal } from './DeauthorizeConnectionModal';
import { IntegrationStatus } from './IntegrationStatus';
import { useApiDestinations, useConnection, useDeleteConnection } from './integration-queries';
import type {
  ConnectionDetail,
  ConnectionParameter,
  ConnectionParameters,
} from './integration-types';

const AUTHORIZATION_COLUMNS = 3;
const SECRET_VALUE_TEXT = 'Secret';

interface ParameterRow extends ConnectionParameter {
  location: ParameterLocation;
}

const LOCATION_LISTS: Record<ParameterLocation, keyof ConnectionParameters> = {
  header: 'headers',
  queryString: 'queryStrings',
  body: 'bodies',
};

function parameterRows(parameters: ConnectionParameters): ParameterRow[] {
  return PARAMETER_LOCATIONS.flatMap((location) =>
    parameters[LOCATION_LISTS[location]].map((parameter) => ({ ...parameter, location })),
  );
}

function detailItems(connection: ConnectionDetail): KeyValuePairsProps.Item[] {
  return [
    { label: 'Name', value: <CopyableValue label="Name" value={connection.name} /> },
    { label: 'ARN', value: <CopyableValue label="ARN" value={connection.arn} /> },
    { label: 'Description', value: connection.description ?? EMPTY_VALUE },
    {
      label: 'Status',
      value: (
        <SpaceBetween size="xxs">
          <IntegrationStatus state={connection.state} />
          {connection.stateReason && (
            <Box color="text-body-secondary">{connection.stateReason}</Box>
          )}
        </SpaceBetween>
      ),
    },
    {
      label: 'Authorization type',
      value: connection.authorizationType
        ? AUTHORIZATION_TYPE_LABELS[connection.authorizationType]
        : EMPTY_VALUE,
    },
    {
      label: 'Secret',
      value: connection.secretArn ? (
        <RouterLink href={secretsManagerPaths.secret(connection.secretArn)}>
          {connection.secretArn}
        </RouterLink>
      ) : (
        EMPTY_VALUE
      ),
    },
    { label: 'AWS KMS key', value: connection.kmsKeyIdentifier ?? 'AWS owned key' },
    { label: 'Creation time', value: formatDateTime(connection.createdAt) },
    { label: 'Last modified', value: formatDateTime(connection.modifiedAt) },
    { label: 'Last authorized', value: formatDateTime(connection.lastAuthorizedAt) },
  ];
}

function authorizationItems(connection: ConnectionDetail): KeyValuePairsProps.Item[] {
  if (connection.oauth) {
    return [
      { label: 'Authorization endpoint', value: connection.oauth.authorizationEndpoint },
      { label: 'HTTP method', value: connection.oauth.httpMethod },
      { label: 'Client ID', value: connection.oauth.clientId },
    ];
  }
  if (connection.username) return [{ label: 'Username', value: connection.username }];
  if (connection.apiKeyName) return [{ label: 'API key name', value: connection.apiKeyName }];
  return [];
}

function ParametersTable({
  title,
  parameters,
}: {
  title: string;
  parameters: ConnectionParameters;
}) {
  return (
    <Table<ParameterRow>
      variant="embedded"
      header={<Header variant="h3">{title}</Header>}
      items={parameterRows(parameters)}
      columnDefinitions={[
        {
          id: 'location',
          header: 'Parameter',
          cell: ({ location }) => PARAMETER_LOCATION_LABELS[location],
        },
        { id: 'key', header: 'Key', cell: ({ key }) => key },
        {
          id: 'value',
          header: 'Value',
          cell: ({ value, isSecret }) => (isSecret ? SECRET_VALUE_TEXT : (value ?? EMPTY_VALUE)),
        },
      ]}
      empty={<Box color="text-body-secondary">No parameters.</Box>}
    />
  );
}

function AuthorizationContainer({ connection }: { connection: ConnectionDetail }) {
  const items = authorizationItems(connection);
  return (
    <Container header={<Header variant="h2">Authorization</Header>}>
      <SpaceBetween size="l">
        {items.length > 0 ? (
          <KeyValuePairs columns={AUTHORIZATION_COLUMNS} items={items} />
        ) : (
          <Box color="text-body-secondary">
            This connection has no authorization. Edit it to enter one.
          </Box>
        )}
        {connection.oauth && (
          <ParametersTable title="OAuth Http Parameters" parameters={connection.oauth.parameters} />
        )}
        <ParametersTable
          title="Invocation Http Parameters"
          parameters={connection.invocationParameters}
        />
      </SpaceBetween>
    </Container>
  );
}

function ConnectionApiDestinations({ connectionArn }: { connectionArn: string }) {
  const destinations = useApiDestinations();
  const items = (destinations.data ?? []).filter(
    (destination) => destination.connectionArn === connectionArn,
  );
  return (
    <Table
      header={<Header counter={`(${items.length})`}>API destinations</Header>}
      items={items}
      loading={destinations.isPending}
      loadingText="Loading API destinations"
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: ({ name }) => (
            <RouterLink href={eventbridgePaths.apiDestination(name)}>{name}</RouterLink>
          ),
          isRowHeader: true,
        },
        { id: 'endpoint', header: 'Invocation endpoint', cell: ({ endpoint }) => endpoint },
        { id: 'method', header: 'HTTP method', cell: ({ httpMethod }) => httpMethod },
      ]}
      empty={<Box color="text-body-secondary">No API destination uses this connection.</Box>}
    />
  );
}

/** Built without a capture. */
export function ConnectionPage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const query = useConnection(name);
  const deletion = useDeleteConnection();
  const [openModal, setOpenModal] = useState<'delete' | 'deauthorize' | null>(null);

  return (
    <>
      <ResourcePage
        resourceType="connection"
        name={name}
        query={query}
        backHref={eventbridgePaths.connections}
        backText="Connections"
        renderActions={(connection) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={() => setOpenModal('delete')}>Delete</Button>
            <Button
              disabled={connection.state !== 'AUTHORIZED'}
              onClick={() => setOpenModal('deauthorize')}
            >
              Deauthorize
            </Button>
            <Button
              variant="primary"
              onClick={() => navigate(eventbridgePaths.editConnection(name))}
            >
              Edit
            </Button>
          </SpaceBetween>
        )}
      >
        {(connection) => (
          <SpaceBetween size="l">
            <DetailPairs title="Connection details" items={detailItems(connection)} />
            <AuthorizationContainer connection={connection} />
            <ConnectionApiDestinations connectionArn={connection.arn} />
          </SpaceBetween>
        )}
      </ResourcePage>
      {openModal === 'deauthorize' && (
        <DeauthorizeConnectionModal name={name} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal === 'delete' && (
        <DeleteResourceModal
          resourceType="connection"
          name={name}
          deletion={deletion}
          variables={name}
          onDismiss={() => setOpenModal(null)}
          onDeleted={() => navigate(eventbridgePaths.connections)}
        >
          API destinations that use it can no longer send requests.
        </DeleteResourceModal>
      )}
    </>
  );
}
