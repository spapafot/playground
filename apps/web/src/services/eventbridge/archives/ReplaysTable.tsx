import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { eventbridgePaths } from '../eventbridge-paths';
import { isReplayCancellable } from './archive-state';
import type { ReplaySummary } from './archive-types';
import { ArchiveStatus } from './ArchiveStatus';
import { useCancelReplay, useReplays } from './archives-queries';
import { useCancelReplayAction } from './use-cancel-replay-action';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ReplaySummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => <RouterLink href={eventbridgePaths.replay(name)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ state }) => <ArchiveStatus state={state} />,
    sortingField: 'state',
  },
  {
    id: 'archive',
    header: 'Archive',
    cell: ({ archiveName }) => (
      <RouterLink href={eventbridgePaths.archive(archiveName)}>{archiveName}</RouterLink>
    ),
    sortingField: 'archiveName',
  },
  {
    id: 'started',
    header: 'Replay start time',
    cell: ({ startedAt }) => formatDateTime(startedAt),
    sortingField: 'startedAt',
  },
  {
    id: 'ended',
    header: 'Replay end time',
    cell: ({ endedAt }) => formatDateTime(endedAt),
    sortingField: 'endedAt',
  },
];

interface ReplaysTableProps {
  /** Only the replays of this archive. */
  archiveName?: string;
}

export function ReplaysTable({ archiveName }: ReplaysTableProps) {
  const navigate = useNavigate();
  const query = useReplays();
  const cancel = useCancelReplayAction(useCancelReplay());
  const replays = archiveName
    ? query.data?.filter((replay) => replay.archiveName === archiveName)
    : query.data;
  const openStart = () => navigate(eventbridgePaths.startReplay(archiveName));

  return (
    <ResourceTable
      title="Replays"
      variant="container"
      query={{ ...query, data: replays }}
      columnDefinitions={COLUMN_DEFINITIONS}
      getKey={({ name }) => name}
      getName={({ name }) => name}
      getSearchTexts={(replay) => [replay.name, replay.archiveName]}
      emptyTitle="No replays"
      emptyDescription="A replay sends the archived events of a time frame to their bus again."
      emptyAction={<Button onClick={openStart}>Start replay</Button>}
      isSelectable
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <Button
            disabled={!selected || !isReplayCancellable(selected.state)}
            loading={cancel.isPending}
            onClick={() => selected && cancel.run(selected.name)}
          >
            Cancel
          </Button>
          <Button variant="primary" onClick={openStart}>
            Start replay
          </Button>
        </SpaceBetween>
      )}
    />
  );
}
