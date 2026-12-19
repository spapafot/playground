import Button from '@cloudscape-design/components/button';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { apigatewayPaths } from '../apigateway-paths';
import { useApiKeys, useDeleteApiKey } from './api-keys-queries';
import type { ApiKey } from './api-keys-types';

/** The dialog keeps its key, so it outlives the row the refreshed list drops. */
type OpenModal = { kind: 'delete'; id: string; name: string } | null;

export function ApiKeyStatus({ enabled }: { enabled: boolean }) {
  return enabled ? (
    <StatusIndicator type="success">Enabled</StatusIndicator>
  ) : (
    <StatusIndicator type="stopped">Disabled</StatusIndicator>
  );
}

/** Built without a capture: the account's API keys, which usage plans hand out to callers. */
export function ApiKeysPage() {
  const navigate = useNavigate();
  const apiKeys = useApiKeys();
  const deleteKey = useDeleteApiKey();
  const [modal, setModal] = useState<OpenModal>(null);

  return (
    <>
      <ResourceTable<ApiKey>
        title="API keys"
        variant="full-page"
        description="Callers send an API key in the X-API-Key header to methods that require one. A key works only on the stages of its usage plans."
        query={apiKeys}
        isSelectable
        getKey={(key) => key.id}
        getName={(key) => key.name}
        getSearchTexts={(key) => [key.name, key.id, key.description ?? '']}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (key) => (
              <Link
                href={apigatewayPaths.apiKey(key.id)}
                onFollow={(event) => {
                  event.preventDefault();
                  navigate(apigatewayPaths.apiKey(key.id));
                }}
              >
                {key.name || key.id}
              </Link>
            ),
            sortingField: 'name',
            isRowHeader: true,
          },
          { id: 'id', header: 'API key ID', cell: (key) => key.id },
          { id: 'status', header: 'Status', cell: (key) => <ApiKeyStatus enabled={key.enabled} /> },
          {
            id: 'description',
            header: 'Description',
            cell: (key) => key.description ?? EMPTY_VALUE,
          },
          {
            id: 'created',
            header: 'Created',
            cell: (key) => formatDateTime(key.createdDate),
            sortingField: 'createdDate',
          },
        ]}
        emptyTitle="No API keys"
        emptyDescription="Create an API key, or import keys from a CSV file."
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              ariaLabel="Delete API key"
              disabled={!selected}
              onClick={() =>
                selected && setModal({ kind: 'delete', id: selected.id, name: selected.name })
              }
            >
              Delete
            </Button>
            <Button onClick={() => navigate(apigatewayPaths.importApiKeys)}>Import</Button>
            <Button variant="primary" onClick={() => navigate(apigatewayPaths.createApiKey)}>
              Create API key
            </Button>
          </SpaceBetween>
        )}
      />
      {modal && (
        <DeleteResourceModal
          resourceType="API key"
          name={modal.name}
          deletion={deleteKey}
          variables={modal.id}
          onDismiss={() => setModal(null)}
        >
          Callers that send the key are refused, and it leaves its usage plans.
        </DeleteResourceModal>
      )}
    </>
  );
}
