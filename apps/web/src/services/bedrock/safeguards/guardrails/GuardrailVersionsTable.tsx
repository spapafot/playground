import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { dialogFailure } from '../../../../components/dialog-failure';
import { FormModal } from '../../../../components/FormModal';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { selectedRows } from '../../selected-rows';
import { guardrailStatus, versionLabel } from '../safeguards-format';
import {
  useCreateGuardrailVersion,
  useDeleteGuardrailVersion,
  useGuardrailVersions,
} from '../safeguards-queries';
import type { GuardrailSummary } from '../safeguards-types';
import { MAX_DESCRIPTION_LENGTH } from './guardrail-form';

const COLUMNS: TableProps.ColumnDefinition<GuardrailSummary>[] = [
  {
    id: 'version',
    header: 'Version',
    cell: (version) => versionLabel(version.version),
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (version) => {
      const status = guardrailStatus(version.status);
      return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
    },
  },
  {
    id: 'description',
    header: 'Description',
    cell: (version) => version.description ?? EMPTY_VALUE,
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    cell: (version) => formatDateTime(version.createdAt),
  },
];

interface ModalProps {
  guardrailId: string;
  guardrailName: string;
  onDismiss: () => void;
}

function CreateVersionModal({ guardrailId, guardrailName, onDismiss }: ModalProps) {
  const { notify } = useNotifications();
  const createVersion = useCreateGuardrailVersion(guardrailId);
  const [description, setDescription] = useState('');
  const descriptionError =
    description.length > MAX_DESCRIPTION_LENGTH
      ? 'The description can have up to 200 characters.'
      : undefined;

  function create(): void {
    if (descriptionError) return;
    createVersion.mutate(description.trim(), {
      onSuccess: (version) => {
        notify({
          type: 'success',
          content: `Version ${version.version} of ${guardrailName} created.`,
        });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Create version"
      saveLabel="Create version"
      saving={createVersion.isPending}
      error={dialogFailure(createVersion.error, 'Failed to create version')}
      onSave={create}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Box>A version is a snapshot of the working draft that applications can use.</Box>
        <FormField
          label={
            <>
              Description - <i>optional</i>
            </>
          }
          constraintText="The description can have up to 200 characters."
          errorText={descriptionError}
        >
          <Textarea value={description} onChange={({ detail }) => setDescription(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

function DeleteVersionModal({
  guardrailId,
  guardrailName,
  version,
  onDismiss,
  onDeleted,
}: ModalProps & { version: string; onDeleted: () => void }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const deleteVersion = useDeleteGuardrailVersion(guardrailId);

  function confirmDelete(): void {
    deleteVersion.mutate(version, {
      onSuccess: () => {
        notify({ type: 'success', content: `Version ${version} of ${guardrailName} deleted.` });
        onDeleted();
      },
      onError: (error) => reportError(error, 'Failed to delete version'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header={`Delete version ${version}?`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={deleteVersion.isPending} onClick={confirmDelete}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      {`Applications that use version ${version} of ${guardrailName} can no longer call it. You can't undo this action.`}
    </Modal>
  );
}

/** The guardrail's numbered versions, built without a capture. */
export function GuardrailVersionsTable({
  guardrailId,
  guardrailName,
}: {
  guardrailId: string;
  guardrailName: string;
}) {
  const { data: versions, error, isPending, refetch } = useGuardrailVersions(guardrailId);
  const [selection, setSelection] = useState<GuardrailSummary[]>([]);
  const selected = selectedRows(versions, selection, ({ version }) => version);
  const [isCreating, setIsCreating] = useState(false);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingVersion, setDeletingVersion] = useState<string | null>(null);
  const [first] = selected;

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="versions" onRetry={() => void refetch()} />
    );
  }

  return (
    <>
      <Table
        items={versions ?? []}
        columnDefinitions={COLUMNS}
        loading={isPending}
        loadingText="Loading versions"
        selectionType="single"
        selectedItems={selected}
        onSelectionChange={({ detail }) => setSelection(detail.selectedItems)}
        trackBy="version"
        ariaLabels={{
          selectionGroupLabel: 'Version selection',
          itemSelectionLabel: (_selection, version) => `Select ${versionLabel(version.version)}`,
          tableLabel: 'Versions',
        }}
        header={
          <Header
            counter={`(${versions?.length ?? 0})`}
            description="Versions are snapshots of the working draft."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  ariaLabel="Delete version"
                  disabled={!first}
                  onClick={() => setDeletingVersion(first?.version ?? null)}
                >
                  Delete
                </Button>
                <Button onClick={() => setIsCreating(true)}>Create version</Button>
              </SpaceBetween>
            }
          >
            Versions
          </Header>
        }
        empty={
          <Box textAlign="center" color="inherit">
            <b>No versions</b>
            <Box variant="p" color="inherit">
              Create a version to use this guardrail from an application.
            </Box>
          </Box>
        }
      />
      {isCreating && (
        <CreateVersionModal
          guardrailId={guardrailId}
          guardrailName={guardrailName}
          onDismiss={() => setIsCreating(false)}
        />
      )}
      {deletingVersion !== null && (
        <DeleteVersionModal
          guardrailId={guardrailId}
          guardrailName={guardrailName}
          version={deletingVersion}
          onDismiss={() => setDeletingVersion(null)}
          onDeleted={() => setSelection([])}
        />
      )}
    </>
  );
}
