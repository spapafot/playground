import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { ResourceNotFound } from '../identity-memory/components/ResourceNotFound';
import { identityPaths } from './identity-paths';
import { useApiKey, useDeleteApiKey } from './identity-queries';
import type { ApiKey } from './identity-types';

function ApiKeyDetails({ apiKey }: { apiKey: ApiKey }) {
  const { secretArn, secretJsonKey } = apiKey;
  return (
    <Container header={<Header variant="h2">API key details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: apiKey.name },
          { label: 'ARN', value: <CopyableValue label="ARN" value={apiKey.arn} /> },
          { label: 'Type', value: 'API key' },
          {
            label: 'API key secret ARN',
            value: secretArn ? (
              <CopyableValue label="API key secret ARN" value={secretArn} />
            ) : (
              EMPTY_VALUE
            ),
          },
          ...(secretJsonKey ? [{ label: 'API key secret JSON key', value: secretJsonKey }] : []),
          { label: 'Created date', value: formatDateTime(apiKey.createdAt) },
          { label: 'Last updated', value: formatDateTime(apiKey.updatedAt) },
        ]}
      />
    </Container>
  );
}

/** Built without a capture. The key itself is never shown, only where it is stored. */
export function ApiKeyDetailsPage() {
  const { apiKeyName = '' } = useParams();
  const navigate = useNavigate();
  const { data: apiKey, error, refetch } = useApiKey(apiKeyName);
  const deleteApiKey = useDeleteApiKey();
  const [isDeleting, setIsDeleting] = useState(false);

  if (isNotFound(error)) {
    return (
      <ResourceNotFound
        resourceLabel="API key"
        id={apiKeyName}
        backHref={identityPaths.outboundAuth}
        backText="Go to Outbound Auth"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button disabled={!apiKey} onClick={() => setIsDeleting(true)}>
                Delete
              </Button>
              <Button
                disabled={!apiKey}
                onClick={() => navigate(identityPaths.editApiKey(apiKeyName))}
              >
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {apiKeyName}
        </Header>
      }
    >
      {error ? (
        <ResourceErrorAlert error={error} resourceLabel="API key" onRetry={() => void refetch()} />
      ) : apiKey ? (
        <ApiKeyDetails apiKey={apiKey} />
      ) : (
        <LoadingState text="Loading API key" />
      )}
      {isDeleting && (
        <DeleteResourceModal
          resourceType="API key"
          name={apiKeyName}
          deletion={deleteApiKey}
          variables={apiKeyName}
          onDismiss={() => setIsDeleting(false)}
          onDeleted={() => navigate(identityPaths.outboundAuth)}
        />
      )}
    </ContentLayout>
  );
}
