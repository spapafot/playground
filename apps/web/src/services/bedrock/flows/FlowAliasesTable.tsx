import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { CopyableValue } from '../../../components/CopyableValue';
import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { DeleteFlowAliasModal } from './DeleteFlowModals';
import { useFlowAliases } from './flow-queries';
import type { FlowAlias, FlowSummary } from './flow-types';
import { CreateFlowAliasModal, EditFlowAliasModal } from './FlowAliasModal';

const COLUMNS: TableProps.ColumnDefinition<FlowAlias>[] = [
  {
    id: 'name',
    header: 'Alias name',
    cell: ({ name }) => name,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'id',
    header: 'Alias ID',
    cell: ({ id, name }) => <CopyableValue label={`ID of ${name}`} value={id} />,
  },
  {
    id: 'version',
    header: 'Associated version',
    cell: ({ version }) => `Version ${version}`,
    sortingComparator: (first, second) => Number(first.version) - Number(second.version),
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => description ?? EMPTY_VALUE,
  },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: ({ updatedAt }) => formatDateTime(updatedAt),
    sortingField: 'updatedAt',
  },
];

/** The "Aliases" section of the flow details. */
export function FlowAliasesTable({ flow }: { flow: FlowSummary }) {
  const query = useFlowAliases(flow.id);
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<FlowAlias | null>(null);
  const [deleting, setDeleting] = useState<FlowAlias | null>(null);
  const canPublish = flow.status === 'Prepared';

  return (
    <>
      <ResourceTable
        title="Aliases"
        variant="container"
        query={query}
        columnDefinitions={COLUMNS}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ name, id, description }) => [name, id, description ?? '']}
        emptyTitle="No aliases"
        emptyDescription="Applications call a flow through an alias, which points to a version."
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              ariaLabel="Delete alias"
              disabled={!selected}
              onClick={() => setDeleting(selected ?? null)}
            >
              Delete
            </Button>
            <Button
              ariaLabel="Edit alias"
              disabled={!selected}
              onClick={() => setEditing(selected ?? null)}
            >
              Edit
            </Button>
            <Button onClick={() => setIsCreating(true)}>Create alias</Button>
          </SpaceBetween>
        )}
      />
      {isCreating && (
        <CreateFlowAliasModal
          flowId={flow.id}
          canPublish={canPublish}
          onDismiss={() => setIsCreating(false)}
        />
      )}
      {editing && (
        <EditFlowAliasModal
          flowId={flow.id}
          alias={editing}
          canPublish={canPublish}
          onDismiss={() => setEditing(null)}
        />
      )}
      {deleting && (
        <DeleteFlowAliasModal flow={flow} alias={deleting} onDismiss={() => setDeleting(null)} />
      )}
    </>
  );
}
