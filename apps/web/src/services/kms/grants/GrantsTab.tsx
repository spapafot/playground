import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatKmsDateTime, formatText } from '../kms-format';
import { type GrantRemoval, useGrants, useRemoveGrant } from '../kms-queries';
import type { Grant, KeySummary } from '../kms-types';
import { CreateGrantModal } from './CreateGrantModal';
import { formatConstraints } from './grant-model';

const GRANT_COLUMNS: TableProps.ColumnDefinition<Grant>[] = [
  { id: 'grantId', header: 'Grant ID', cell: (grant) => grant.grantId, isRowHeader: true },
  { id: 'name', header: 'Name', cell: (grant) => formatText(grant.name) },
  { id: 'grantee', header: 'Grantee principal', cell: (grant) => grant.granteePrincipal },
  {
    id: 'retiring',
    header: 'Retiring principal',
    cell: (grant) => formatText(grant.retiringPrincipal),
  },
  { id: 'operations', header: 'Operations', cell: (grant) => grant.operations.join(', ') },
  { id: 'constraints', header: 'Constraints', cell: formatConstraints },
  {
    id: 'creationDate',
    header: 'Creation date',
    cell: (grant) => formatKmsDateTime(grant.creationDate),
  },
];

const REMOVAL_TEXT: Record<
  GrantRemoval,
  { title: string; button: string; done: string; body: string }
> = {
  retire: {
    title: 'Retire grant',
    button: 'Retire',
    done: 'Retired',
    body: 'Retire a grant when the grantee no longer needs it. The grantee loses the permissions of the grant.',
  },
  revoke: {
    title: 'Revoke grant',
    button: 'Revoke',
    done: 'Revoked',
    body: 'Revoke a grant to deny the permissions it allows. The grantee loses the permissions of the grant.',
  },
};

interface RemoveGrantModalProps {
  keyId: string;
  grantId: string;
  removal: GrantRemoval;
  onDismiss: () => void;
}

function RemoveGrantModal({ keyId, grantId, removal, onDismiss }: RemoveGrantModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const removeGrant = useRemoveGrant(keyId);
  const text = REMOVAL_TEXT[removal];

  function confirm(): void {
    removeGrant.mutate(
      { grantId, removal },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `${text.done} the grant ${grantId}.` });
          onDismiss();
        },
        onError: (error) => {
          reportError(error, `Failed to ${removal} the grant`);
          onDismiss();
        },
      },
    );
  }

  return (
    <Modal
      visible
      header={text.title}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={removeGrant.isPending} onClick={confirm}>
              {text.button}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="s">
        <Box variant="p">{text.body}</Box>
        <Box variant="p">
          Grant ID: <Box variant="code">{grantId}</Box>
        </Box>
      </SpaceBetween>
    </Modal>
  );
}

type OpenModal = { kind: 'create' } | { kind: GrantRemoval; grantId: string } | null;

interface GrantsTabProps {
  keySummary: KeySummary;
  /** False on keys pending deletion, which refuse every change. */
  editable: boolean;
}

/** Built without a capture: the console shows no grants; the table follows ListGrants. */
export function GrantsTab({ keySummary, editable }: GrantsTabProps) {
  const { data: grants, error, isPending, refetch } = useGrants(keySummary.keyId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  // Read the selection from the current list, so a grant removed elsewhere is not acted on
  const selected = (grants ?? []).find((grant) => grant.grantId === selectedId);
  // KMS creates grants on enabled keys only
  const canCreate = editable && keySummary.keyState === 'Enabled';

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="grants" onRetry={() => void refetch()} />
    );
  }

  return (
    <>
      <Table
        items={grants ?? []}
        columnDefinitions={GRANT_COLUMNS}
        variant="container"
        selectionType="single"
        trackBy="grantId"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedId(detail.selectedItems[0]?.grantId ?? null)}
        loading={isPending}
        loadingText="Loading grants"
        wrapLines
        ariaLabels={{
          selectionGroupLabel: 'Grant selection',
          itemSelectionLabel: (_selection, grant) => `Select ${grant.grantId}`,
          tableLabel: 'Grants',
        }}
        header={
          <Header
            variant="h2"
            counter={`(${grants?.length ?? 0})`}
            description="Grants give principals permission to use this key in the operations they name."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!editable || !selected}
                  onClick={() =>
                    selected && setOpenModal({ kind: 'retire', grantId: selected.grantId })
                  }
                >
                  Retire
                </Button>
                <Button
                  disabled={!editable || !selected}
                  onClick={() =>
                    selected && setOpenModal({ kind: 'revoke', grantId: selected.grantId })
                  }
                >
                  Revoke
                </Button>
                <Button
                  variant="primary"
                  disabled={!canCreate}
                  onClick={() => setOpenModal({ kind: 'create' })}
                >
                  Create grant
                </Button>
              </SpaceBetween>
            }
          >
            Grants
          </Header>
        }
        empty={<EmptyState title="No grants" description="This key has no grants." />}
      />
      {openModal?.kind === 'create' && (
        <CreateGrantModal keySummary={keySummary} onDismiss={() => setOpenModal(null)} />
      )}
      {(openModal?.kind === 'retire' || openModal?.kind === 'revoke') && (
        <RemoveGrantModal
          keyId={keySummary.keyId}
          grantId={openModal.grantId}
          removal={openModal.kind}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </>
  );
}
