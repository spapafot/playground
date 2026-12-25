import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { formatDateTime } from '../../../utils/format';
import { DeleteKnowledgeBasesModal } from './DeleteKnowledgeBasesModal';
import {
  countOrEmpty,
  formatKnowledgeBaseType,
  knowledgeBaseStatus,
} from './knowledge-bases-format';
import { knowledgeBasesPaths } from './knowledge-bases-paths';
import { useKnowledgeBases } from './knowledge-bases-queries';
import type { KnowledgeBaseSummary } from './knowledge-bases-types';
import { matchCountText } from '../../../utils/match-count';
import { selectedRows } from '../selected-rows';

const CREATE_LABEL = 'Create Managed KB';

type MoreActionId = 'edit' | 'delete';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<KnowledgeBaseSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (knowledgeBase) => (
      <RouterLink href={knowledgeBasesPaths.knowledgeBase(knowledgeBase.id)}>
        {knowledgeBase.name}
      </RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (knowledgeBase) => {
      const status = knowledgeBaseStatus(knowledgeBase.status);
      return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
    },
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
    cell: (knowledgeBase) => countOrEmpty(knowledgeBase.lastSyncWarningCount),
    sortingField: 'lastSyncWarningCount',
  },
];

function matchesKnowledgeBase(knowledgeBase: KnowledgeBaseSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [
    knowledgeBase.name,
    knowledgeBase.id,
    knowledgeBaseStatus(knowledgeBase.status).label,
    formatKnowledgeBaseType(knowledgeBase.type),
  ].some((field) => field.toLowerCase().includes(searchText));
}

/** The capture's "How it works" panel, without its artwork and the links to pages Playground lacks. */
function HowItWorks({ onCreate }: { onCreate: () => void }) {
  return (
    <ExpandableSection
      variant="container"
      defaultExpanded
      headerText="How it works"
      headerInfo={<InfoLink topic="How it works" />}
    >
      <ColumnLayout columns={3}>
        <SpaceBetween size="s">
          <Box variant="h3" color="text-body-secondary">
            1. Create a KB
          </Box>
          <Box variant="p">
            Create a KB using either a Managed KB with native connectors, parsing, vector storage,
            and embeddings, or bring your own vector store for greater control over indexing and
            retrieval. Connect data sources and keep them synchronized to ensure they are retrieval
            ready.
          </Box>
          <Button onClick={onCreate}>{CREATE_LABEL}</Button>
        </SpaceBetween>
        <SpaceBetween size="s">
          <Box variant="h3" color="text-body-secondary">
            2. Integrate with agents through Gateway
          </Box>
          <Box variant="p">
            Use your KB within any application or add it as an AgentCore Gateway target to make it
            available to your agents. Leverage strategies like Agentic Retrieval to access relevant
            information from your data and support complex, multi-step workflows.
          </Box>
        </SpaceBetween>
        <SpaceBetween size="s">
          <Box variant="h3" color="text-body-secondary">
            3. Assess performance
          </Box>
          <Box variant="p">
            Test your KB to validate retrieval quality pre-deployment, then monitor retrieval
            metrics, sessions, traces, and spans to understand the performance, latency, and
            reliability of your KB from development through production.
          </Box>
        </SpaceBetween>
      </ColumnLayout>
    </ExpandableSection>
  );
}

/** Knowledge Bases (KB), from 25-knowledge-bases.html. */
export function KnowledgeBaseListPage() {
  const navigate = useNavigate();
  const { data: knowledgeBases, error, isPending, refetch } = useKnowledgeBases();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deleting, setDeleting] = useState<readonly KnowledgeBaseSummary[] | null>(null);

  function openCreateForm(): void {
    navigate(knowledgeBasesPaths.createManaged);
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
      selection: { trackBy: 'id' },
    });

  const selectedItems = selectedRows(knowledgeBases, collectionProps.selectedItems, ({ id }) => id);
  const totalCount = knowledgeBases?.length ?? 0;
  const counter =
    selectedItems.length > 0 ? `(${selectedItems.length}/${totalCount})` : `(${totalCount})`;

  function runMoreAction(actionId: MoreActionId): void {
    const [first] = selectedItems;
    if (actionId === 'edit' && first) navigate(knowledgeBasesPaths.edit(first.id));
    if (actionId === 'delete') setDeleting(selectedItems);
  }

  return (
    <ContentLayout header={<Header variant="h1">Knowledge Bases (KB)</Header>}>
      <SpaceBetween size="l">
        <HowItWorks onCreate={openCreateForm} />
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
          selectionType="multi"
          trackBy="id"
          loading={isPending}
          loadingText="Loading Knowledge Bases"
          resizableColumns
          enableKeyboardNavigation
          ariaLabels={{
            selectionGroupLabel: 'Knowledge Base selection',
            allItemsSelectionLabel: () => 'Select all Knowledge Bases',
            itemSelectionLabel: (_selection, knowledgeBase) => `Select ${knowledgeBase.name}`,
            tableLabel: 'Knowledge Bases (KB)',
          }}
          header={
            <Header
              counter={counter}
              description="View and manage your KBs."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button variant="primary" onClick={openCreateForm}>
                    {CREATE_LABEL}
                  </Button>
                  <ButtonDropdown
                    variant="icon"
                    ariaLabel="More actions"
                    items={[
                      { id: 'edit', text: 'Edit', disabled: selectedItems.length !== 1 },
                      { id: 'delete', text: 'Delete', disabled: selectedItems.length === 0 },
                    ]}
                    onItemClick={({ detail }) => runMoreAction(detail.id as MoreActionId)}
                  />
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
      {deleting && (
        <DeleteKnowledgeBasesModal
          knowledgeBases={deleting}
          onDismiss={() => setDeleting(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}
