import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { CopyableValue } from '../../../../components/CopyableValue';
import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatCognitoDateTime } from '../../cognito-format';
import {
  useAddClientSecret,
  useClientSecrets,
  useDeleteClientSecret,
} from '../applications-queries';
import type { ClientSecretSummary } from '../applications-types';
import { DeleteConfirmationModal } from '../../components/DeleteConfirmationModal';
import { findSelectedRow } from '../../selected-row';

/** Cognito keeps at most two secrets per client, so one can be rotated out. */
const MAX_CLIENT_SECRETS = 2;
const DESCRIPTION =
  'An app client can have two secrets at a time, so that you can rotate them. It always keeps ' +
  'at least one.';

interface ClientSecretsTableProps {
  poolId: string;
  clientId: string;
}

/** Built without a capture, from ListUserPoolClientSecrets and its add and delete operations. */
export function ClientSecretsTable({ poolId, clientId }: ClientSecretsTableProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: secrets, error, isPending, refetch } = useClientSecrets(poolId, clientId);
  const addSecret = useAddClientSecret(poolId, clientId);
  const deleteSecret = useDeleteClientSecret(poolId, clientId);
  const [selected, setSelected] = useState<ClientSecretSummary[]>([]);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingSecret, setDeletingSecret] = useState<ClientSecretSummary | null>(null);
  const secretCount = secrets?.length ?? 0;
  const selectedSecret = findSelectedRow(secrets, selected, 'clientSecretId');

  function add(): void {
    addSecret.mutate(undefined, {
      onSuccess: (secret) =>
        notify({
          type: 'success',
          header: 'Client secret added',
          content: (
            <SpaceBetween size="xxs">
              <Box variant="span">This is the only time that the new secret is shown.</Box>
              <CopyableValue label="New client secret" value={secret.clientSecretValue} />
            </SpaceBetween>
          ),
        }),
      onError: (addError) => reportError(addError, 'Failed to add client secret'),
    });
  }

  function confirmDelete(): void {
    if (!deletingSecret) return;
    deleteSecret.mutate(deletingSecret.clientSecretId, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Client secret deleted.' });
        setSelected([]);
      },
      onError: (deleteError) => reportError(deleteError, 'Failed to delete client secret'),
      onSettled: () => setDeletingSecret(null),
    });
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="client secrets"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        items={secrets ?? []}
        columnDefinitions={[
          {
            id: 'clientSecretId',
            header: 'Client secret ID',
            cell: (secret) => secret.clientSecretId,
            isRowHeader: true,
          },
          {
            id: 'createDate',
            header: 'Created time',
            cell: (secret) => formatCognitoDateTime(secret.createDate),
          },
        ]}
        variant="container"
        selectionType="single"
        trackBy="clientSecretId"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        loading={isPending}
        loadingText="Loading client secrets"
        ariaLabels={{
          selectionGroupLabel: 'Client secret selection',
          itemSelectionLabel: (_selection, secret) => `Select ${secret.clientSecretId}`,
          tableLabel: 'Client secrets',
        }}
        empty={<EmptyState title="No client secrets" description="This client has no secrets." />}
        header={
          <Header
            variant="h2"
            counter={`(${secretCount})`}
            info={<InfoLink topic="Client secrets" />}
            description={DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selectedSecret || secretCount <= 1}
                  onClick={() => setDeletingSecret(selectedSecret ?? null)}
                >
                  Delete
                </Button>
                <Button
                  disabled={isPending || secretCount >= MAX_CLIENT_SECRETS}
                  loading={addSecret.isPending}
                  onClick={add}
                >
                  Add client secret
                </Button>
              </SpaceBetween>
            }
          >
            Client secrets
          </Header>
        }
      />
      {deletingSecret && (
        <DeleteConfirmationModal
          title="Delete client secret?"
          loading={deleteSecret.isPending}
          onConfirm={confirmDelete}
          onDismiss={() => setDeletingSecret(null)}
        >
          Delete the client secret <b>{deletingSecret.clientSecretId}</b>? Apps that use it can no
          longer authenticate with this app client.
        </DeleteConfirmationModal>
      )}
    </SpaceBetween>
  );
}
