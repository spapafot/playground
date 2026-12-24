import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { formatDateTime } from '../../../../utils/format';
import { agentCorePaths } from '../../agentcore-paths';
import { RuntimeStatus } from '../components/RuntimeStatus';
import { runtimePaths } from '../runtime-paths';
import { useAgentRuntimes } from '../runtime-queries';
import type { AgentRuntimeSummary } from '../runtime-types';
import { DeleteAgentModal } from './DeleteAgentModal';
import { matchCountText } from '../../../../utils/match-count';

const RESOURCE_LABEL = 'agents';
const PAGINATION_LABELS = {
  nextPageLabel: 'Next page',
  previousPageLabel: 'Previous page',
  pageLabel: (pageNumber: number) => `Page ${pageNumber}`,
};
// The capture's card width: two cards side by side from the xs breakpoint
const CARD_GRID = [{ colspan: { default: 12, xs: 6 } }];

function matchesAgent(agent: AgentRuntimeSummary, filteringText: string): boolean {
  const text = filteringText.trim().toLowerCase();
  return [agent.name, agent.id].some((value) => value.toLowerCase().includes(text));
}

/**
 * The capture's empty state without "Use a managed harness": ListHarnesses is a stub, so a
 * harness agent could be created but never listed.
 */
function NoAgents() {
  return (
    <Container
      header={
        <Header variant="h2" description="Choose how you want to build your first agent.">
          You don&apos;t have any agents yet
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Grid gridDefinition={CARD_GRID}>
          <Container fitHeight>
            <SpaceBetween size="s">
              <Box variant="h3">Bring your own code</Box>
              <Box variant="p" color="text-body-secondary">
                Deploy an agent built with any framework on a serverless runtime.
              </Box>
              <RouterLink href={runtimePaths.deployAgent}>Deploy your code</RouterLink>
            </SpaceBetween>
          </Container>
        </Grid>
        <SpaceBetween direction="horizontal" size="xs">
          <Box variant="span">Setting up tools first?</Box>
          <RouterLink href={agentCorePaths.gateways}>Create a gateway</RouterLink>
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}

/** Built without a capture: the agents deployed on the runtime. */
function AgentRuntimesTable({
  agents,
  isFetching,
  onRefresh,
  onDelete,
}: {
  agents: AgentRuntimeSummary[];
  isFetching: boolean;
  onRefresh: () => void;
  onDelete: (agent: AgentRuntimeSummary) => void;
}) {
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [selected, setSelected] = useState<AgentRuntimeSummary[]>([]);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(agents, {
      filtering: {
        filteringFunction: matchesAgent,
        noMatch: (
          <EmptyState
            title="No matches"
            description="No agents match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {},
    });
  // The list refreshes while agents change state; keep the selection on the fresh row
  const selectedAgent = agents.find((agent) => agent.id === selected[0]?.id);

  return (
    <>
      <Table
        {...collectionProps}
        items={items}
        selectionType="single"
        selectedItems={selectedAgent ? [selectedAgent] : []}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="id"
        variant="container"
        resizableColumns
        ariaLabels={{
          selectionGroupLabel: 'Agent selection',
          itemSelectionLabel: (_selection, agent) => `Select ${agent.name}`,
          tableLabel: 'Agent runtimes',
        }}
        columnDefinitions={[
          {
            id: 'name',
            header: 'Name',
            cell: (agent) => (
              <RouterLink href={runtimePaths.agent(agent.id)}>{agent.name}</RouterLink>
            ),
            sortingField: 'name',
            isRowHeader: true,
          },
          { id: 'id', header: 'ID', cell: (agent) => agent.id, sortingField: 'id' },
          {
            id: 'status',
            header: 'Status',
            cell: (agent) => <RuntimeStatus status={agent.status} />,
          },
          { id: 'version', header: 'Version', cell: (agent) => agent.version },
          {
            id: 'updatedAt',
            header: 'Last updated',
            cell: (agent) => formatDateTime(agent.updatedAt),
            sortingField: 'updatedAt',
          },
        ]}
        header={
          <Header
            counter={`(${agents.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh agents"
                  loading={isFetching}
                  onClick={onRefresh}
                />
                <Button
                  disabled={!selectedAgent || selectedAgent.status === 'DELETING'}
                  onClick={() => selectedAgent && onDelete(selectedAgent)}
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(runtimePaths.deployAgent)}>
                  Deploy your code
                </Button>
              </SpaceBetween>
            }
          >
            Agent runtimes
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find agents"
            filteringAriaLabel="Find agents"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
    </>
  );
}

export function AgentsPage() {
  const { data: agents, error, isPending, isFetching, refetch } = useAgentRuntimes();
  // Kept here, because the table goes away with its last agent before the dialog is done
  const [deletingAgent, setDeletingAgent] = useState<AgentRuntimeSummary | null>(null);

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      );
    }
    if (isPending || !agents) return <LoadingState text="Loading agents" />;
    if (agents.length === 0) return <NoAgents />;
    return (
      <AgentRuntimesTable
        agents={agents}
        isFetching={isFetching}
        onRefresh={() => void refetch()}
        onDelete={setDeletingAgent}
      />
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">Agents</Header>}>
      {renderContent()}
      {deletingAgent && (
        <DeleteAgentModal
          agent={deletingAgent}
          onDismiss={() => setDeletingAgent(null)}
          onDeleted={() => setDeletingAgent(null)}
        />
      )}
    </ContentLayout>
  );
}
