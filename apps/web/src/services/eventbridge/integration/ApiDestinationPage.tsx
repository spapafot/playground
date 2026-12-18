import Button from '@cloudscape-design/components/button';
import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { DetailPairs } from '../components/DetailPairs';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { IntegrationStatus } from './IntegrationStatus';
import { useApiDestination, useDeleteApiDestination } from './integration-queries';
import type { ApiDestinationDetail } from './integration-types';

function detailItems(destination: ApiDestinationDetail): KeyValuePairsProps.Item[] {
  return [
    { label: 'Name', value: <CopyableValue label="Name" value={destination.name} /> },
    { label: 'ARN', value: <CopyableValue label="ARN" value={destination.arn} /> },
    { label: 'Description', value: destination.description ?? EMPTY_VALUE },
    { label: 'Status', value: <IntegrationStatus state={destination.state} /> },
    {
      label: 'Invocation endpoint',
      value: <CopyableValue label="Invocation endpoint" value={destination.endpoint} />,
    },
    { label: 'HTTP method', value: destination.httpMethod },
    {
      label: 'Invocation rate limit per second',
      value: destination.rateLimitPerSecond ?? EMPTY_VALUE,
    },
    {
      label: 'Connection',
      value: (
        <RouterLink href={eventbridgePaths.connection(destination.connectionName)}>
          {destination.connectionName}
        </RouterLink>
      ),
    },
    { label: 'Creation time', value: formatDateTime(destination.createdAt) },
    { label: 'Last modified', value: formatDateTime(destination.modifiedAt) },
  ];
}

/** Built without a capture. */
export function ApiDestinationPage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const query = useApiDestination(name);
  const deletion = useDeleteApiDestination();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  return (
    <>
      <ResourcePage
        resourceType="API destination"
        name={name}
        query={query}
        backHref={eventbridgePaths.apiDestinations}
        backText="API destinations"
        renderActions={() => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={() => setIsDeleteOpen(true)}>Delete</Button>
            <Button
              variant="primary"
              onClick={() => navigate(eventbridgePaths.editApiDestination(name))}
            >
              Edit
            </Button>
          </SpaceBetween>
        )}
      >
        {(destination) => (
          <DetailPairs title="API destination details" items={detailItems(destination)} />
        )}
      </ResourcePage>
      {isDeleteOpen && (
        <DeleteResourceModal
          resourceType="API destination"
          name={name}
          deletion={deletion}
          variables={name}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(eventbridgePaths.apiDestinations)}
        >
          Rules that send events to it fail to deliver them.
        </DeleteResourceModal>
      )}
    </>
  );
}
