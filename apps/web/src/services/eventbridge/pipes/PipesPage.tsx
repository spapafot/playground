import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { TARGET_KIND_LABELS } from '../eventbridge-format';
import { resourceNameFromArn } from '../../resource-pages';
import { eventbridgePaths } from '../eventbridge-paths';
import { PIPE_SOURCE_LABELS } from './pipe-labels';
import { pipeToggle } from './pipe-state';
import type { PipeSummary } from './pipe-types';
import { PipeStatus } from './PipeStatus';
import { useDeletePipe, usePipes } from './pipes-queries';
import { usePipeToggle } from './use-pipe-toggle';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<PipeSummary>[] = [
  {
    id: 'name',
    header: 'Pipe name',
    cell: ({ name }) => <RouterLink href={eventbridgePaths.pipe(name)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ state }) => <PipeStatus state={state} />,
    sortingField: 'state',
  },
  {
    id: 'source',
    header: 'Source',
    cell: ({ sourceArn, sourceKind }) =>
      `${PIPE_SOURCE_LABELS[sourceKind]}: ${resourceNameFromArn(sourceArn)}`,
    sortingField: 'sourceArn',
  },
  {
    id: 'enrichment',
    header: 'Enrichment',
    cell: ({ enrichmentArn }) => (enrichmentArn ? resourceNameFromArn(enrichmentArn) : EMPTY_VALUE),
    sortingField: 'enrichmentArn',
  },
  {
    id: 'target',
    header: 'Target',
    cell: ({ targetArn, targetKind }) =>
      `${TARGET_KIND_LABELS[targetKind]}: ${resourceNameFromArn(targetArn)}`,
    sortingField: 'targetArn',
  },
  {
    id: 'modified',
    header: 'Last modified',
    cell: ({ modifiedAt }) => formatDateTime(modifiedAt),
    sortingField: 'modifiedAt',
  },
];

/** Built without a capture. */
export function PipesPage() {
  const navigate = useNavigate();
  const query = usePipes();
  const deletion = useDeletePipe();
  const { toggle, isPending } = usePipeToggle();
  const [pipeToDelete, setPipeToDelete] = useState<PipeSummary | null>(null);
  const openCreate = () => navigate(eventbridgePaths.createPipe);

  return (
    <>
      <ResourceTable
        title="Pipes"
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ arn }) => arn}
        getName={({ name }) => name}
        getSearchTexts={({ name, sourceArn, targetArn }) => [name, sourceArn, targetArn]}
        emptyTitle="No pipes"
        emptyDescription="A pipe moves records from one source to one target."
        emptyAction={<Button onClick={openCreate}>Create pipe</Button>}
        isSelectable
        renderActions={(selected) => {
          const selectedToggle = selected ? pipeToggle(selected.state) : undefined;
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!selected || selectedToggle?.disabledReason !== undefined}
                disabledReason={selectedToggle?.disabledReason}
                loading={isPending}
                onClick={() => selected && toggle(selected)}
              >
                {selectedToggle?.label ?? 'Stop'}
              </Button>
              <Button
                disabled={!selected}
                onClick={() => selected && navigate(eventbridgePaths.editPipe(selected.name))}
              >
                Edit
              </Button>
              <Button disabled={!selected} onClick={() => setPipeToDelete(selected ?? null)}>
                Delete
              </Button>
              <Button variant="primary" onClick={openCreate}>
                Create pipe
              </Button>
            </SpaceBetween>
          );
        }}
      />
      {pipeToDelete && (
        <DeleteResourceModal
          resourceType="pipe"
          name={pipeToDelete.name}
          deletion={deletion}
          variables={pipeToDelete.name}
          onDismiss={() => setPipeToDelete(null)}
        />
      )}
    </>
  );
}
