import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { HowItWorks } from '../components/HowItWorks';
import { StatusCell } from '../components/StatusCell';
import { formatKnowledgeBaseType, knowledgeBaseStatus } from '../identity-memory-format';
import { identityMemoryPaths } from '../identity-memory-paths';
import { useKnowledgeBases } from '../identity-memory-queries';
import type { KnowledgeBaseSummary } from '../identity-memory-types';
import { matchCountText } from '../../../../utils/match-count';

const CREATE_LABEL = 'Create Managed KB';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<KnowledgeBaseSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (knowledgeBase) => (
      <RouterLink href={identityMemoryPaths.bedrockKnowledgeBase(knowledgeBase.id)}>
        {knowledgeBase.name}
      </RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (knowledgeBase) => <StatusCell status={knowledgeBaseStatus(knowledgeBase.status)} />,
    sortingField: 'status',
  },
  {
    id: 'type',
    header: 'Type',
    cell: (knowledgeBase) => formatKnowledgeBaseType(knowledgeBase.type),
    sortingField: 'type',
  },
  {
    id: 'dataSources',
    header: 'Data sources',
    cell: (knowledgeBase) => knowledgeBase.dataSourceCount,
    sortingField: 'dataSourceCount',
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    cell: (knowledgeBase) => formatDateTime(knowledgeBase.createdAt),
    sortingField: 'createdAt',
  },
  {
    id: 'lastSyncedAt',
    header: 'Last sync date',
    cell: (knowledgeBase) => formatDateTime(knowledgeBase.lastSyncedAt),
    sortingField: 'lastSyncedAt',
  },
  {
    id: 'lastSyncWarnings',
    header: 'Last sync warnings',
    cell: (knowledgeBase) => knowledgeBase.lastSyncWarningCount ?? EMPTY_VALUE,
    sortingField: 'lastSyncWarningCount',
  },
];

function matchesKnowledgeBase(knowledgeBase: KnowledgeBaseSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [
    knowledgeBase.name,
    knowledgeBase.id,
    knowledgeBase.status,
    formatKnowledgeBaseType(knowledgeBase.type),
  ].some((field) => field.toLowerCase().includes(searchText));
}

/**
 * Knowledge Bases (KB), from 05-knowledge-bases.html. The same bedrock-agent knowledge bases as
 * the Bedrock console, read from Bedrock's API; names and "Create Managed KB" open Bedrock's
 * pages. Test and Use with Amazon Quick are left out, so rows cannot be selected.
 */
export function KnowledgeBasesPage() {
  const navigate = useNavigate();
  const { data: knowledgeBases, error, isPending, isFetching, refetch } = useKnowledgeBases();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  function openCreateForm(): void {
    navigate(identityMemoryPaths.bedrockCreateManagedKnowledgeBase);
  }

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(knowledgeBases ?? [], {
      filtering: {
        filteringFunction: matchesKnowledgeBase,
        empty: (
          <EmptyState
            title="No Knowledge Base"
            description="No Knowledge Base to display"
            action={
              <Button variant="primary" onClick={openCreateForm}>
                {CREATE_LABEL}
              </Button>
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No Knowledge Base matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true },
      },
      pagination: { pageSize },
    });

  return (
    <ContentLayout header={<Header variant="h1">Knowledge Bases (KB)</Header>}>
      <SpaceBetween size="l">
        <HowItWorks
          withInfo
          steps={[
            {
              title: 'Create a KB',
              description:
                'Create a KB using either a Managed KB with native connectors, parsing, vector storage, and embeddings, or bring your own vector store for greater control over indexing and retrieval. Connect data sources and keep them synchronized to ensure they are retrieval ready.',
              action: (
                <div>
                  <Button onClick={openCreateForm}>{CREATE_LABEL}</Button>
                </div>
              ),
            },
            {
              title: 'Integrate it within agents through Gateway',
              description:
                'Use your KB within any application or add it as an AgentCore Gateway target to make it available to your agents. Leverage strategies like Agentic Retrieval to access relevant information from your data and support complex, multi-step workflows.',
            },
            {
              title: 'Assess performance',
              description:
                'Test your KB to validate retrieval quality pre-deployment, then monitor retrieval metrics, sessions, traces, and spans to understand the performance, latency, and reliability of your KB from development through production.',
            },
          ]}
        />
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="Knowledge Bases"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={COLUMN_DEFINITIONS}
          variant="container"
          resizableColumns
          trackBy="id"
          loading={isPending}
          loadingText="Loading Knowledge Bases"
          ariaLabels={{ tableLabel: 'Knowledge Bases (KB)' }}
          header={
            <Header
              description="View and manage your KBs."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh Knowledge Bases"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button variant="primary" onClick={openCreateForm}>
                    {CREATE_LABEL}
                  </Button>
                </SpaceBetween>
              }
            >
              Knowledge Bases (KB)
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find KB"
              filteringAriaLabel="Find KB"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="Knowledge Bases"
              onPageSizeChange={setPageSize}
            />
          }
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
