import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown, {
  type ButtonDropdownProps,
} from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { type ReactNode, useState } from 'react';

import type { ApiError } from '../../../api/client';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { dialogFailure } from '../../../components/dialog-failure';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ConfirmModal } from '../components/ConfirmModal';
import type { CredentialStatus } from './user-credentials-api';
import {
  type CredentialActions,
  useCredentialDeleteMutation,
  useCredentialStatusMutation,
} from './user-credentials-queries';

const ACTIVATE_ID = 'activate';
const DEACTIVATE_ID = 'deactivate';
const DELETE_ID = 'delete';

export function StatusCell({ status }: { status: string }) {
  return status === 'Active' ? (
    <StatusIndicator type="success">Active</StatusIndicator>
  ) : (
    <StatusIndicator type="stopped">{status || 'Inactive'}</StatusIndicator>
  );
}

export interface ExtraAction<Item> {
  id: string;
  text: string;
  onSelect: (item: Item) => void;
}

interface CredentialTableProps<Item> {
  title: string;
  description: string;
  learnMoreHref: string;
  /** The singular name of one item, for flashes and dialogs, for example "SSH public key". */
  noun: string;
  emptyText: string;
  createLabel: string;
  maxItems: number;
  items: Item[] | undefined;
  isLoading: boolean;
  error: ApiError | null;
  onRetry: () => void;
  getId: (item: Item) => string;
  getStatus: (item: Item) => string;
  columns: TableProps.ColumnDefinition<Item>[];
  actions: CredentialActions;
  extraActions?: ExtraAction<Item>[];
  onCreate: () => void;
  isCreating?: boolean;
  /** Modals of the extra actions and the create button. */
  children?: ReactNode;
}

/**
 * The tables of the Security credentials tab after Access keys (built without a capture): a
 * single selection with "Actions" (Activate or Deactivate, Delete) and a create button.
 */
export function CredentialTable<Item>({
  title,
  description,
  learnMoreHref,
  noun,
  emptyText,
  createLabel,
  maxItems,
  items = [],
  isLoading,
  error,
  onRetry,
  getId,
  getStatus,
  columns,
  actions,
  extraActions = [],
  onCreate,
  isCreating = false,
  children,
}: CredentialTableProps<Item>) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setStatus = useCredentialStatusMutation(actions);
  const deleteItem = useCredentialDeleteMutation(actions);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const selectedItem = items.find((item) => getId(item) === selectedId);
  const isActive = selectedItem !== undefined && getStatus(selectedItem) === 'Active';

  function changeStatus(id: string, status: CredentialStatus): void {
    setStatus.mutate(
      { id, status },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `${noun} ${id} ${status === 'Active' ? 'activated' : 'deactivated'}.`,
          }),
        onError: (mutationError) => reportError(mutationError, `Failed to update the ${noun}`),
      },
    );
  }

  function confirmDelete(id: string): void {
    deleteItem.mutate(id, {
      onSuccess: () => {
        notify({ type: 'success', content: `${noun} ${id} deleted.` });
        setDeletingId(null);
        setSelectedId(null);
      },
    });
  }

  function openDelete(id: string): void {
    // Without the error of an earlier try
    deleteItem.reset();
    setDeletingId(id);
  }

  function selectAction({ detail }: { detail: ButtonDropdownProps.ItemClickDetails }): void {
    if (!selectedItem) return;
    const id = getId(selectedItem);
    if (detail.id === ACTIVATE_ID) changeStatus(id, 'Active');
    else if (detail.id === DEACTIVATE_ID) changeStatus(id, 'Inactive');
    else if (detail.id === DELETE_ID) openDelete(id);
    else extraActions.find((action) => action.id === detail.id)?.onSelect(selectedItem);
  }

  const createButton = (
    <Button disabled={items.length >= maxItems} loading={isCreating} onClick={onCreate}>
      {createLabel}
    </Button>
  );

  return (
    <SpaceBetween size="s">
      {error && <ResourceErrorAlert error={error} resourceLabel={title} onRetry={onRetry} />}
      <Table
        variant="container"
        items={items}
        loading={isLoading}
        loadingText={`Loading ${title}`}
        trackBy={getId}
        selectionType="single"
        selectedItems={selectedItem ? [selectedItem] : []}
        onSelectionChange={({ detail }) => {
          const [item] = detail.selectedItems;
          setSelectedId(item ? getId(item) : null);
        }}
        ariaLabels={{
          selectionGroupLabel: `${title} selection`,
          itemSelectionLabel: (_selection, item) => `Select ${getId(item)}`,
          tableLabel: title,
        }}
        header={
          <Header
            counter={`(${items.length})`}
            description={
              <>
                {description}{' '}
                <Link external href={learnMoreHref} variant="primary" fontSize="inherit">
                  Learn more
                </Link>
              </>
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <ButtonDropdown
                  ariaLabel={`Actions for ${title}`}
                  disabled={!selectedItem}
                  loading={setStatus.isPending}
                  items={[
                    ...extraActions.map(({ id, text }) => ({ id, text })),
                    isActive
                      ? { id: DEACTIVATE_ID, text: 'Deactivate' }
                      : { id: ACTIVATE_ID, text: 'Activate' },
                    { id: DELETE_ID, text: 'Delete' },
                  ]}
                  onItemClick={selectAction}
                >
                  Actions
                </ButtonDropdown>
                {createButton}
              </SpaceBetween>
            }
          >
            {title}
          </Header>
        }
        columnDefinitions={columns}
        empty={
          <SpaceBetween size="s" alignItems="center">
            <Box color="text-body-secondary">{emptyText}</Box>
            {createButton}
          </SpaceBetween>
        }
      />
      {deletingId !== null && (
        <ConfirmModal
          title={`Delete ${deletingId}?`}
          confirmLabel="Delete"
          loading={deleteItem.isPending}
          error={dialogFailure(deleteItem.error, `Failed to delete the ${noun}`)}
          onConfirm={() => confirmDelete(deletingId)}
          onDismiss={() => setDeletingId(null)}
        >
          Delete the {noun} <b>{deletingId}</b> permanently? Anything that uses it can no longer
          authenticate.
        </ConfirmModal>
      )}
      {children}
    </SpaceBetween>
  );
}
