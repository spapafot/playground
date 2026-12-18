import Button from '@cloudscape-design/components/button';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import type { QueueDetail } from '../../../api/types';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { ResourceLink } from '../../eventbridge/components/ResourceLink';
import { eventbridgePaths } from '../../eventbridge/eventbridge-paths';
import type { PipeSummary } from '../../eventbridge/pipes/pipe-types';
import { PipeStatus } from '../../eventbridge/pipes/PipeStatus';
import { usePipes } from '../../eventbridge/pipes/pipes-queries';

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
    id: 'enrichment',
    header: 'Enrichment',
    cell: ({ enrichmentArn }) =>
      enrichmentArn ? <ResourceLink arn={enrichmentArn} /> : EMPTY_VALUE,
    sortingField: 'enrichmentArn',
  },
  {
    id: 'target',
    header: 'Target',
    cell: ({ targetArn }) => <ResourceLink arn={targetArn} />,
    sortingField: 'targetArn',
  },
  {
    id: 'modified',
    header: 'Last modified',
    cell: ({ modifiedAt }) => formatDateTime(modifiedAt),
    sortingField: 'modifiedAt',
  },
];

/** The pipes that read from the queue. Built without a capture. */
export function QueuePipesTab({ queue }: { queue: QueueDetail }) {
  const navigate = useNavigate();
  const query = usePipes(queue.arn);

  return (
    <ResourceTable
      title="EventBridge Pipes"
      variant="container"
      description="Pipes that read messages from this queue and send them to a target."
      query={query}
      columnDefinitions={COLUMN_DEFINITIONS}
      getKey={({ arn }) => arn}
      getName={({ name }) => name}
      getSearchTexts={({ name, targetArn }) => [name, targetArn]}
      emptyTitle="No pipes"
      emptyDescription="No pipe reads from this queue."
      renderActions={() => (
        <Button onClick={() => navigate(eventbridgePaths.createPipeFrom(queue.arn))}>
          Connect to EventBridge Pipes
        </Button>
      )}
    />
  );
}
