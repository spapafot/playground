import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { useCreateKeyAlias, useDeleteKeyAlias, useKeyAliases } from '../kms-queries';
import type { KeyAlias } from '../kms-types';
import { TAKEN_ALIAS_MESSAGE, validateAlias } from '../kms-validation';
import { AliasField } from './AliasField';

const HTTP_CONFLICT = 409;

const ALIAS_COLUMNS: TableProps.ColumnDefinition<KeyAlias>[] = [
  { id: 'name', header: 'Alias name', cell: (alias) => alias.name, isRowHeader: true },
  {
    id: 'arn',
    header: 'Alias ARN',
    cell: (alias) => <CopyableValue label={`ARN of ${alias.name}`} value={alias.arn} />,
  },
];

function CreateAliasModal({ keyId, onDismiss }: { keyId: string; onDismiss: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createAlias = useCreateKeyAlias(keyId);
  const [alias, setAlias] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [takenAlias, setTakenAlias] = useState<string | null>(null);
  const error =
    (hasSubmitted ? validateAlias(alias.trim()) : null) ??
    (takenAlias === alias.trim() ? TAKEN_ALIAS_MESSAGE : null);

  function save(): void {
    setHasSubmitted(true);
    const trimmed = alias.trim();
    if (validateAlias(trimmed) !== null) return;
    createAlias.mutate(trimmed, {
      onSuccess: () => {
        notify({ type: 'success', content: `Created the alias ${trimmed}.` });
        onDismiss();
      },
      onError: (failure) => {
        if (failure.status === HTTP_CONFLICT) {
          setTakenAlias(trimmed);
          return;
        }
        reportError(failure, 'Failed to create alias');
      },
    });
  }

  return (
    <Modal
      visible
      header="Create alias"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={createAlias.isPending} onClick={save}>
              Create alias
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <AliasField value={alias} errorText={error} onChange={setAlias} />
    </Modal>
  );
}

function DeleteAliasModal({
  keyId,
  alias,
  onDismiss,
}: {
  keyId: string;
  alias: string;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteAlias = useDeleteKeyAlias(keyId);

  function confirm(): void {
    deleteAlias.mutate(alias, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the alias ${alias}.` });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to delete alias'),
    });
  }

  return (
    <Modal
      visible
      header={`Delete alias ${alias}?`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={deleteAlias.isPending} onClick={confirm}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      The alias is deleted. The key is not affected.
    </Modal>
  );
}

/** Built without a capture. */
export function AliasesTab({ keyId, editable }: { keyId: string; editable: boolean }) {
  const { data: aliases, error, isPending, refetch } = useKeyAliases(keyId);
  const [selected, setSelected] = useState<KeyAlias[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingAlias, setDeletingAlias] = useState<KeyAlias | null>(null);
  const selectedAlias = selected[0];

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="aliases" onRetry={() => void refetch()} />
    );
  }

  return (
    <>
      <Table
        items={aliases ?? []}
        columnDefinitions={ALIAS_COLUMNS}
        variant="container"
        selectionType="single"
        trackBy="name"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        loading={isPending}
        loadingText="Loading aliases"
        ariaLabels={{
          selectionGroupLabel: 'Alias selection',
          itemSelectionLabel: (_selection, alias) => `Select ${alias.name}`,
          tableLabel: 'Aliases',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${aliases?.length ?? 0})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!editable || !selectedAlias}
                  onClick={() => setDeletingAlias(selectedAlias ?? null)}
                >
                  Delete
                </Button>
                <Button variant="primary" disabled={!editable} onClick={() => setIsCreating(true)}>
                  Create alias
                </Button>
              </SpaceBetween>
            }
          >
            Aliases
          </Header>
        }
        empty={<EmptyState title="No aliases" description="This key has no aliases." />}
      />
      {isCreating && <CreateAliasModal keyId={keyId} onDismiss={() => setIsCreating(false)} />}
      {deletingAlias && (
        <DeleteAliasModal
          keyId={keyId}
          alias={deletingAlias.name}
          onDismiss={() => {
            setDeletingAlias(null);
            setSelected([]);
          }}
        />
      )}
    </>
  );
}
