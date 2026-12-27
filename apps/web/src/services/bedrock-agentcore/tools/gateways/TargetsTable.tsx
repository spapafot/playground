import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { StatusCell } from '../components/StatusCell';
import { canSynchronize, formatTargetType, isSettling } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useDeleteTarget, useSynchronizeTarget, useTargets } from '../tools-queries';
import type { TargetSummary } from '../tools-types';

function targetColumns(gatewayId: string): TableProps.ColumnDefinition<TargetSummary>[] {
  return [
    {
      id: 'name',
      header: 'Target name',
      cell: (target) => (
        <RouterLink href={toolsPaths.target(gatewayId, target.id)}>{target.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    { id: 'status', header: 'Status', cell: (target) => <StatusCell status={target.status} /> },
    {
      id: 'targetType',
      header: 'Target type',
      cell: (target) => formatTargetType(target.targetType),
    },
    {
      id: 'description',
      header: 'Description',
      cell: (target) => target.description ?? EMPTY_VALUE,
    },
    {
      id: 'lastSynchronizedAt',
      header: 'Last synchronized',
      cell: (target) => formatDateTime(target.lastSynchronizedAt),
    },
    {
      id: 'createdAt',
      header: 'Creation time',
      cell: (target) => formatDateTime(target.createdAt),
      sortingField: 'createdAt',
    },
  ];
}

/** Built without a capture. Synchronize works on MCP server targets only. */
export function TargetsTable({ gatewayId, disabled }: { gatewayId: string; disabled: boolean }) {
  const { data: targets, error, isPending, refetch } = useTargets(gatewayId);
  const deleteTarget = useDeleteTarget(gatewayId);
  const synchronize = useSynchronizeTarget(gatewayId);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const navigate = useNavigate();
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingTarget, setDeletingTarget] = useState<TargetSummary | null>(null);
  const addButton = (
    <Button disabled={disabled} onClick={() => navigate(toolsPaths.addTarget(gatewayId))}>
      Add target
    </Button>
  );
  const { items, actions, collectionProps } = useCollection(targets ?? [], {
    filtering: {
      empty: (
        <EmptyState
          title="No targets"
          description="Add a target to give the gateway tools."
          action={addButton}
        />
      ),
    },
    sorting: { defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true } },
    selection: { trackBy: 'id', keepSelection: true },
  });
  // The collection keeps the object selected before a refetch, so the row's status is looked up
  const selectedId = collectionProps.selectedItems?.[0]?.id;
  const selected = targets?.find(({ id }) => id === selectedId);
  const actionable = selected && !isSettling(selected.status) ? selected : null;
  const synchronizable = actionable && canSynchronize(actionable.targetType) ? actionable : null;

  function startSynchronize(target: TargetSummary): void {
    synchronize.mutate(target.id, {
      onSuccess: () => notify({ type: 'info', content: `Synchronizing target ${target.name}.` }),
      onError: (syncError: ApiError) =>
        reportError(syncError, `Failed to synchronize target ${target.name}`),
    });
  }

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="targets" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={targetColumns(gatewayId)}
        variant="container"
        resizableColumns
        selectionType="single"
        trackBy="id"
        loading={isPending}
        loadingText="Loading targets"
        ariaLabels={{
          selectionGroupLabel: 'Target selection',
          itemSelectionLabel: (_selection, target) => `Select ${target.name}`,
          tableLabel: 'Targets',
        }}
        header={
          <Header
            counter={`(${targets?.length ?? 0})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!synchronizable}
                  loading={synchronize.isPending}
                  onClick={() => synchronizable && startSynchronize(synchronizable)}
                >
                  Synchronize
                </Button>
                <Button
                  ariaLabel="Edit target"
                  disabled={!actionable}
                  onClick={() =>
                    actionable && navigate(toolsPaths.editTarget(gatewayId, actionable.id))
                  }
                >
                  Edit
                </Button>
                <Button
                  ariaLabel="Delete target"
                  disabled={!actionable}
                  onClick={() => setDeletingTarget(actionable)}
                >
                  Delete
                </Button>
                <Button
                  variant="primary"
                  disabled={disabled}
                  onClick={() => navigate(toolsPaths.addTarget(gatewayId))}
                >
                  Add target
                </Button>
              </SpaceBetween>
            }
          >
            Targets
          </Header>
        }
      />
      {deletingTarget && (
        <DeleteResourceModal
          label="target"
          title="Target"
          name={deletingTarget.name}
          isDeleting={deleteTarget.isPending}
          deleteResource={() => deleteTarget.mutateAsync(deletingTarget.id)}
          onDismiss={() => setDeletingTarget(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
