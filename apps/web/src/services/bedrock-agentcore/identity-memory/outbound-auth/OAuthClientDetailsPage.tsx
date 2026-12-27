import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { CopyableValue } from '../../../../components/CopyableValue';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../../utils/format';
import { DeleteResourcesModal } from '../components/DeleteResourcesModal';
import { ResourceNotFound } from '../components/ResourceNotFound';
import { StatusCell } from '../components/StatusCell';
import { formatOptional, formatVendor, oauthClientStatus } from '../identity-memory-format';
import { identityMemoryPaths } from '../identity-memory-paths';
import { useDeleteOAuthClients, useOAuthClient } from '../identity-memory-queries';
import type { OAuthClient } from '../identity-memory-types';

function copyable(label: string, value: string | null) {
  return value ? <CopyableValue label={label} value={value} /> : formatOptional(value);
}

function discoveryItems(client: OAuthClient): KeyValuePairsProps.Item[] {
  const metadata = client.authorizationServerMetadata;
  if (!metadata) {
    return [{ label: 'Discovery URL', value: copyable('Discovery URL', client.discoveryUrl) }];
  }
  return [
    { label: 'Issuer', value: metadata.issuer },
    { label: 'Authorization endpoint', value: metadata.authorizationEndpoint },
    { label: 'Token endpoint', value: metadata.tokenEndpoint },
  ];
}

function ClientDetails({ client }: { client: OAuthClient }) {
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Name', value: client.name },
    { label: 'ARN', value: <CopyableValue label="ARN" value={client.arn} /> },
    { label: 'Type', value: 'OAuth client' },
    { label: 'Provider', value: formatVendor(client.vendor) },
    { label: 'Status', value: <StatusCell status={oauthClientStatus(client.status)} /> },
    { label: 'Client ID', value: formatOptional(client.clientId) },
    ...discoveryItems(client),
    ...(client.callbackUrl
      ? [{ label: 'Callback URL', value: copyable('Callback URL', client.callbackUrl) }]
      : []),
    { label: 'Client secret ARN', value: copyable('Client secret ARN', client.clientSecretArn) },
    ...(client.clientSecretJsonKey
      ? [{ label: 'Client secret JSON key', value: client.clientSecretJsonKey }]
      : []),
    { label: 'Created date', value: formatDateTime(client.createdAt) },
    { label: 'Last updated', value: formatDateTime(client.updatedAt) },
    ...(client.failureReason ? [{ label: 'Failure reason', value: client.failureReason }] : []),
  ];
  return (
    <Container header={<Header variant="h2">OAuth client details</Header>}>
      <KeyValuePairs columns={3} items={items} />
    </Container>
  );
}

/** Built without a capture. The client secret is never shown, only where it is stored. */
export function OAuthClientDetailsPage() {
  const { clientName = '' } = useParams();
  const navigate = useNavigate();
  const { data: client, error, isPending, refetch } = useOAuthClient(clientName);
  const deleteClients = useDeleteOAuthClients();
  const [isDeleting, setIsDeleting] = useState(false);

  if (isNotFound(error)) {
    return (
      <ResourceNotFound
        resourceLabel="OAuth client"
        id={clientName}
        backHref={identityMemoryPaths.outboundAuth}
        backText="Go to Outbound Auth"
      />
    );
  }

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel="OAuth client"
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending) return <LoadingState text="Loading OAuth client" />;
    return <ClientDetails client={client} />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!client} onClick={() => setIsDeleting(true)}>
                Delete
              </Button>
              <Button
                disabled={!client}
                onClick={() => navigate(identityMemoryPaths.editOAuthClient(clientName))}
              >
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {clientName}
        </Header>
      }
    >
      {renderContent()}
      {isDeleting && (
        <DeleteResourcesModal
          resources={[{ key: clientName, name: clientName }]}
          labels={['OAuth client', 'OAuth clients']}
          title="OAuth client"
          isDeleting={deleteClients.isPending}
          deleteResources={(names) => deleteClients.mutateAsync(names)}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(identityMemoryPaths.outboundAuth)}
        />
      )}
    </ContentLayout>
  );
}
