import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { ResourceTable } from '../../../../components/ResourceTable';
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
      cell: ({ id, name }) => (
        <RouterLink href={toolsPaths.target(gatewayId, id)}>{name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Target status',
      cell: ({ status }) => <StatusCell status={status} />,
      sortingField: 'status',
    },
    {
      id: 'targetType',
      header: 'Target type',
      cell: ({ targetType }) => formatTargetType(targetType),
      sortingField: 'targetType',
    },
    {
      id: 'description',
      header: 'Description',
      cell: ({ description }) => description ?? EMPTY_VALUE,
      sortingField: 'description',
    },
    {
      id: 'updatedAt',
      header: 'Last modified',
      cell: ({ updatedAt }) => formatDateTime(updatedAt),
      sortingField: 'updatedAt',
    },
    {
      id: 'lastSynchronizedAt',
      header: 'Last synced',
      cell: ({ lastSynchronizedAt }) => formatDateTime(lastSynchronizedAt),
      sortingField: 'lastSynchronizedAt',
    },
  ];
}

/** Only MCP server targets can be synchronized. */
export function TargetsTable({ gatewayId, disabled }: { gatewayId: string; disabled: boolean }) {
  const deleteTarget = useDeleteTarget(gatewayId);
  const synchronize = useSynchronizeTarget(gatewayId);
  const { notify } = useNotifications();
  const reportError = useReportError();
  const navigate = useNavigate();
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingTarget, setDeletingTarget] = useState<TargetSummary | null>(null);
  const openAddTarget = () => navigate(toolsPaths.addTarget(gatewayId));

  function startSynchronize(target: TargetSummary): void {
    synchronize.mutate(target.id, {
      onSuccess: () => notify({ type: 'info', content: `Synchronizing target ${target.name}.` }),
      onError: (error) => reportError(error, `Failed to synchronize target ${target.name}`),
    });
  }

  function renderActions(selected: TargetSummary | undefined) {
    const actionable = selected && !isSettling(selected.status) ? selected : null;
    const synchronizable = actionable && canSynchronize(actionable.targetType) ? actionable : null;
    return (
      <SpaceBetween direction="horizontal" size="xs">
        <Button
          iconName="refresh"
          disabled={!synchronizable}
          loading={synchronize.isPending}
          onClick={() => synchronizable && startSynchronize(synchronizable)}
        >
          Sync
        </Button>
        <Button
          ariaLabel="Edit target"
          disabled={!actionable}
          onClick={() => actionable && navigate(toolsPaths.editTarget(gatewayId, actionable.id))}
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
          ariaLabel="Add target"
          disabled={disabled}
          onClick={openAddTarget}
        >
          Add
        </Button>
      </SpaceBetween>
    );
  }

  return (
    <>
      <ResourceTable
        title="Targets"
        info={<InfoLink topic="Targets" />}
        description="Targets contain multiple tools that are defined as part of this Gateway various protocols. You can define multiple targets for this Gateway. Some target types require sync and others do not."
        variant="container"
        query={useTargets(gatewayId)}
        columnDefinitions={targetColumns(gatewayId)}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name, description }) => [id, name, description ?? '']}
        emptyTitle="No targets"
        emptyDescription="Add a target to give the gateway tools."
        emptyAction={
          <Button disabled={disabled} onClick={openAddTarget}>
            Add target
          </Button>
        }
        hidesRefresh
        isSelectable
        renderActions={renderActions}
      />
      {deletingTarget && (
        <DeleteResourceModal
          label="target"
          title="Target"
          name={deletingTarget.name}
          isDeleting={deleteTarget.isPending}
          deleteResource={() => deleteTarget.mutateAsync(deletingTarget.id)}
          onDismiss={() => setDeletingTarget(null)}
          onDeleted={() => undefined}
        />
      )}
    </>
  );
}
