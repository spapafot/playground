import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { dialogFailure } from '../../../components/dialog-failure';
import { EmptyState } from '../../../components/EmptyState';
import { FormModal } from '../../../components/FormModal';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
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
        if (failure.status === HTTP_CONFLICT) setTakenAlias(trimmed);
      },
    });
  }

  return (
    <FormModal
      header="Create alias"
      saveLabel="Create alias"
      saving={createAlias.isPending}
      error={
        takenAlias === null ? dialogFailure(createAlias.error, 'Failed to create alias') : undefined
      }
      onSave={save}
      onDismiss={onDismiss}
    >
      <AliasField value={alias} errorText={error} onChange={setAlias} />
    </FormModal>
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
  const deleteAlias = useDeleteKeyAlias(keyId);

  function confirm(): void {
    deleteAlias.mutate(alias, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the alias ${alias}.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header={`Delete alias ${alias}?`}
      saveLabel="Delete"
      saving={deleteAlias.isPending}
      error={dialogFailure(deleteAlias.error, 'Failed to delete alias')}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      The alias is deleted. The key is not affected.
    </FormModal>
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
