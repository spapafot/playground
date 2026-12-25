import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../tools/components/StatusCell';
import { isSettling, NO_CHANGE_WHILE_SETTLING } from '../tools/tools-format';
import { CAPACITY_LIMITATION } from './capacity-format';
import { capacityPaths } from './capacity-paths';
import { useCapacityProviders } from './capacity-queries';
import type { CapacityProviderSummary } from './capacity-types';
import { DeleteCapacityProviderModal, EditCapacityProviderModal } from './CapacityProviderModals';

const COLUMNS: TableProps.ColumnDefinition<CapacityProviderSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ id, name }) => <RouterLink href={capacityPaths.provider(id)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'id',
    header: 'Capacity provider ID',
    cell: ({ id }) => id,
    sortingField: 'id',
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => <StatusCell status={status} />,
    sortingField: 'status',
  },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: ({ updatedAt }) => formatDateTime(updatedAt),
    sortingField: 'updatedAt',
  },
];

const DESCRIPTION =
  'Use capacity providers to define the EC2 infrastructure your agents run on. Specify instance types, networking, and storage - AWS handles provisioning and scaling automatically.';

export function CapacityProvidersPage() {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<{
    type: 'edit' | 'delete';
    provider: CapacityProviderSummary;
  } | null>(null);
  const close = () => setDialog(null);

  return (
    <>
      <ResourceTable
        title="Capacity providers"
        description={`${DESCRIPTION} ${CAPACITY_LIMITATION}`}
        query={useCapacityProviders()}
        columnDefinitions={COLUMNS}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name }) => [id, name]}
        emptyTitle="No capacity providers"
        emptyDescription=""
        defaultSorting={{ columnId: 'updatedAt', isDescending: true }}
        isSelectable
        renderActions={(selected) => {
          const isBusy = selected !== undefined && isSettling(selected.status);
          const state = {
            disabled: !selected || isBusy,
            disabledReason: isBusy ? NO_CHANGE_WHILE_SETTLING : undefined,
          };
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                {...state}
                onClick={() => selected && setDialog({ type: 'delete', provider: selected })}
              >
                Delete
              </Button>
              <Button
                {...state}
                onClick={() => selected && setDialog({ type: 'edit', provider: selected })}
              >
                Edit
              </Button>
              <Button
                disabled={!selected}
                onClick={() => selected && navigate(capacityPaths.duplicate(selected.id))}
              >
                Duplicate
              </Button>
              <Button variant="primary" onClick={() => navigate(capacityPaths.create)}>
                Create capacity provider
              </Button>
            </SpaceBetween>
          );
        }}
      />
      {dialog?.type === 'delete' && (
        <DeleteCapacityProviderModal provider={dialog.provider} onDismiss={close} />
      )}
      {dialog?.type === 'edit' && (
        <EditCapacityProviderModal id={dialog.provider.id} onDismiss={close} />
      )}
    </>
  );
}
