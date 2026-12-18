import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatByteCount, formatDateTime } from '../../../utils/format';
import { eventbridgePaths, REPLAYS_TAB_ID, TAB_QUERY_PARAMETER } from '../eventbridge-paths';
import { formatRetention } from './archive-format';
import type { ArchiveSummary } from './archive-types';
import { ArchiveStatus } from './ArchiveStatus';
import { useArchives, useDeleteArchive } from './archives-queries';
import { ReplaysTable } from './ReplaysTable';

const ARCHIVES_TAB_ID = 'archives';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<ArchiveSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => <RouterLink href={eventbridgePaths.archive(name)}>{name}</RouterLink>,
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
    id: 'source',
    header: 'Source',
    cell: ({ eventBusName }) => (
      <RouterLink href={eventbridgePaths.eventBus(eventBusName)}>{eventBusName}</RouterLink>
    ),
    sortingField: 'eventBusName',
  },
  {
    id: 'retention',
    header: 'Retention period',
    cell: ({ retentionDays }) => formatRetention(retentionDays),
    sortingField: 'retentionDays',
  },
  {
    id: 'events',
    header: 'Events',
    cell: ({ eventCount }) => eventCount,
    sortingField: 'eventCount',
  },
  {
    id: 'size',
    header: 'Size',
    cell: ({ sizeInBytes }) => formatByteCount(sizeInBytes),
    sortingField: 'sizeInBytes',
  },
  {
    id: 'created',
    header: 'Creation time',
    cell: ({ createdAt }) => formatDateTime(createdAt),
    sortingField: 'createdAt',
  },
];

function ArchivesTable() {
  const navigate = useNavigate();
  const query = useArchives();
  const deletion = useDeleteArchive();
  // Kept apart from the selection, which is gone as soon as the list no longer has the archive
  const [archiveToDelete, setArchiveToDelete] = useState<string | null>(null);
  const openCreate = () => navigate(eventbridgePaths.createArchive());

  return (
    <>
      <ResourceTable
        title="Archives"
        variant="container"
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={({ name }) => name}
        getName={({ name }) => name}
        getSearchTexts={({ name, eventBusName }) => [name, eventBusName]}
        emptyTitle="No archives"
        emptyDescription="An archive keeps the events of a bus so that you can replay them."
        emptyAction={<Button onClick={openCreate}>Create archive</Button>}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && navigate(eventbridgePaths.startReplay(selected.name))}
            >
              Start replay
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && navigate(eventbridgePaths.editArchive(selected.name))}
            >
              Edit
            </Button>
            <Button disabled={!selected} onClick={() => setArchiveToDelete(selected?.name ?? null)}>
              Delete
            </Button>
            <Button variant="primary" onClick={openCreate}>
              Create archive
            </Button>
          </SpaceBetween>
        )}
      />
      {archiveToDelete !== null && (
        <DeleteResourceModal
          resourceType="archive"
          name={archiveToDelete}
          deletion={deletion}
          variables={archiveToDelete}
          onDismiss={() => setArchiveToDelete(null)}
        >
          Its events are lost.
        </DeleteResourceModal>
      )}
    </>
  );
}

/** Built without a capture. The open tab is kept in the URL query. */
export function ArchivesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTabId =
    searchParams.get(TAB_QUERY_PARAMETER) === REPLAYS_TAB_ID ? REPLAYS_TAB_ID : ARCHIVES_TAB_ID;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="An archive keeps the events of a bus. A replay sends them to the bus again."
        >
          Archives
        </Header>
      }
    >
      <Tabs
        ariaLabel="Archives and replays"
        activeTabId={activeTabId}
        onChange={({ detail }) =>
          setSearchParams({ [TAB_QUERY_PARAMETER]: detail.activeTabId }, { replace: true })
        }
        tabs={[
          { id: ARCHIVES_TAB_ID, label: 'Archives', content: <ArchivesTable /> },
          { id: REPLAYS_TAB_ID, label: 'Replays', content: <ReplaysTable /> },
        ]}
      />
    </ContentLayout>
  );
}
