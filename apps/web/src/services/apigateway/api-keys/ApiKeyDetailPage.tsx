import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { ResourceTags } from '../ApiTags';
import { apigatewayPaths } from '../apigateway-paths';
import { ApiKeyStatus } from './ApiKeysPage';
import { useApiKey, useDeleteApiKey, useSetApiKeyTags } from './api-keys-queries';
import type { ApiKeyDetail } from './api-keys-types';
import { EditApiKeyModal } from './EditApiKeyModal';
import { KeyUsagePlansTable } from './KeyUsagePlansTable';

const KEY_COLUMNS = 3;
const HIDDEN_KEY = '\u2022'.repeat(20);

type OpenModal = 'edit' | 'delete' | null;

function KeyValue({ value }: { value: string | null }) {
  const [isShown, setIsShown] = useState(false);
  if (!value) return <>{EMPTY_VALUE}</>;
  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <Box variant="code">{isShown ? value : HIDDEN_KEY}</Box>
      <Button variant="inline-link" onClick={() => setIsShown((shown) => !shown)}>
        {isShown ? 'Hide' : 'Show'}
      </Button>
    </SpaceBetween>
  );
}

function ApiKeyDetails({ apiKey }: { apiKey: ApiKeyDetail }) {
  return (
    <Container header={<Header variant="h2">API key details</Header>}>
      <KeyValuePairs
        columns={KEY_COLUMNS}
        items={[
          { label: 'Name', value: apiKey.name || EMPTY_VALUE },
          { label: 'API key ID', value: apiKey.id },
          { label: 'Description', value: apiKey.description ?? EMPTY_VALUE },
          { label: 'Status', value: <ApiKeyStatus enabled={apiKey.enabled} /> },
          { label: 'API key', value: <KeyValue value={apiKey.value} /> },
          { label: 'Created', value: formatDateTime(apiKey.createdDate) },
          { label: 'Last updated', value: formatDateTime(apiKey.lastUpdatedDate) },
        ]}
      />
    </Container>
  );
}

/** Built without a capture: one API key, its usage plans and its tags. */
export function ApiKeyDetailPage() {
  const keyId = useParams().keyId ?? '';
  const navigate = useNavigate();
  const { data: apiKey, error, isPending, refetch } = useApiKey(keyId);
  const deleteKey = useDeleteApiKey();
  const setTags = useSetApiKeyTags(keyId);
  const [modal, setModal] = useState<OpenModal>(null);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="API key not found"
        message={`The API key ${keyId} does not exist or was deleted.`}
        backHref={apigatewayPaths.apiKeys}
        backText="Back to API keys"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="API key" onRetry={() => void refetch()} />
    );
  }
  if (isPending) return <LoadingState text="Loading API key" />;

  const name = apiKey.name || apiKey.id;
  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setModal('delete')}>Delete</Button>
              <Button onClick={() => setModal('edit')}>Edit</Button>
            </SpaceBetween>
          }
        >
          {name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ApiKeyDetails apiKey={apiKey} />
        <KeyUsagePlansTable apiKey={{ id: apiKey.id, name }} />
        <ResourceTags
          tags={apiKey.tags}
          resourceName={name}
          setTags={setTags}
          emptyDescription="This API key has no tags."
        />
      </SpaceBetween>
      {modal === 'edit' && <EditApiKeyModal apiKey={apiKey} onDismiss={() => setModal(null)} />}
      {modal === 'delete' && (
        <DeleteResourceModal
          resourceType="API key"
          name={name}
          deletion={deleteKey}
          variables={apiKey.id}
          onDismiss={() => setModal(null)}
          onDeleted={() => navigate(apigatewayPaths.apiKeys)}
        >
          Callers that send the key are refused, and it leaves its usage plans.
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}
