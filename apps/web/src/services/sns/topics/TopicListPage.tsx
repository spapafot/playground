import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { matchCountText } from '../../../utils/match-count';
import { formatSelectionCounter } from '../../../utils/table-text';
import { snsPaths } from '../sns-paths';
import { useTopics } from '../sns-queries';
import type { TopicSummary } from '../sns-types';
import { DeleteTopicModal } from './DeleteTopicModal';

const RESOURCE_LABEL = 'topics';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<TopicSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (topic) => <RouterLink href={snsPaths.topic(topic.arn)}>{topic.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  { id: 'type', header: 'Type', cell: (topic) => topic.type, sortingField: 'type' },
  { id: 'arn', header: 'ARN', cell: (topic) => topic.arn, sortingField: 'arn' },
];

function matchesTopic(topic: TopicSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [topic.name, topic.arn].some((field) => field.toLowerCase().includes(searchText));
}

export function TopicListPage() {
  const { data: topics, error, isPending, isFetching, refetch } = useTopics();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Not the selection: the refreshed list drops the deleted topic while the dialog is still open
  const [topicToDelete, setTopicToDelete] = useState<TopicSummary | null>(null);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(topics ?? [], {
      filtering: {
        filteringFunction: matchesTopic,
        empty: (
          <EmptyState
            title="No topics"
            description="To get started, create a topic."
            action={<Button onClick={() => navigate(snsPaths.createTopic)}>Create topic</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No topics match the search."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'arn' },
    });

  // The collection keeps the row as it was when the user selected it
  const selectedArn = collectionProps.selectedItems?.[0]?.arn;
  const selectedTopic = topics?.find(({ arn }) => arn === selectedArn);
  const hasSelection = selectedTopic !== undefined;

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="full-page"
        stickyHeader
        resizableColumns
        selectionType="single"
        trackBy="arn"
        loading={isPending}
        loadingText="Loading topics"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Topic selection',
          itemSelectionLabel: (_selection, topic) => `Select ${topic.name}`,
          tableLabel: 'Topics',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={formatSelectionCounter(topics?.length ?? 0, hasSelection)}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh topics"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!selectedTopic}
                  onClick={() => selectedTopic && navigate(snsPaths.editTopic(selectedTopic.arn))}
                >
                  Edit
                </Button>
                <Button
                  disabled={!hasSelection}
                  onClick={() => setTopicToDelete(selectedTopic ?? null)}
                >
                  Delete
                </Button>
                <Button
                  disabled={!selectedTopic}
                  onClick={() => selectedTopic && navigate(snsPaths.publish(selectedTopic.arn))}
                >
                  Publish message
                </Button>
                <Button variant="primary" onClick={() => navigate(snsPaths.createTopic)}>
                  Create topic
                </Button>
              </SpaceBetween>
            }
          >
            Topics
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search"
            filteringAriaLabel="Search topics"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber}`,
            }}
          />
        }
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {topicToDelete && (
        <DeleteTopicModal
          topic={topicToDelete}
          onDismiss={() => setTopicToDelete(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
