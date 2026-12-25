import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Cards from '@cloudscape-design/components/cards';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { formatDateTime } from '../../../../utils/format';
import { useModelNames } from '../components/use-model-names';
import { formatLastUpdated, type ModelNames } from '../inference-format';
import { inferencePaths } from '../inference-paths';
import { usePromptRouters } from '../inference-queries';
import type { PromptRouter } from '../inference-types';
import { DeletePromptRoutersModal } from './DeletePromptRoutersModal';
import { formatRouterModels, formatRoutingCriteria } from './router-display';
import { matchCountText } from '../../../../utils/match-count';
import { selectedRows } from '../../selected-rows';

const RESOURCE_LABEL = 'prompt routers';

function LastUpdated({ timestamp }: { timestamp: number }) {
  return (
    <Box textAlign="right">
      Last Updated
      <br />
      {formatLastUpdated(timestamp)}
    </Box>
  );
}

function RouterNameLink({ router }: { router: PromptRouter }) {
  return <RouterLink href={inferencePaths.router(router.arn)}>{router.name}</RouterLink>;
}

function configuredColumns(names: ModelNames): TableProps.ColumnDefinition<PromptRouter>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      cell: (router) => <RouterNameLink router={router} />,
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'routingCriteria',
      header: 'Routing criteria',
      cell: formatRoutingCriteria,
      sortingField: 'responseQualityDifference',
    },
    {
      id: 'models',
      header: 'Selected models',
      cell: (router) => formatRouterModels(router, names),
    },
    {
      id: 'createdAt',
      header: 'Created at',
      cell: (router) => formatDateTime(router.createdAt),
      sortingField: 'createdAt',
    },
  ];
}

function matchesRouter(router: PromptRouter, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [router.name, router.description ?? ''].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

export function ConfiguredRoutersTable() {
  const {
    data: routers,
    error,
    isPending,
    isFetching,
    refetch,
    dataUpdatedAt,
  } = usePromptRouters('custom');
  const names = useModelNames();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingRouters, setDeletingRouters] = useState<readonly PromptRouter[]>([]);
  const configureButton = (
    <Button onClick={() => navigate(inferencePaths.createRouter)}>Configure prompt router</Button>
  );
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(routers ?? [], {
      filtering: {
        filteringFunction: matchesRouter,
        empty: (
          <EmptyState
            title="No prompt routers"
            description="There are currently no resources."
            action={configureButton}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No prompt routers match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {},
      selection: { trackBy: 'arn', keepSelection: true },
    });
  const selected = selectedRows(routers, collectionProps.selectedItems, (router) => router.arn);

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
        columnDefinitions={configuredColumns(names)}
        variant="container"
        resizableColumns
        selectionType="multi"
        trackBy="arn"
        loading={isPending}
        loadingText="Loading prompt routers"
        ariaLabels={{
          selectionGroupLabel: 'Prompt router selection',
          allItemsSelectionLabel: () => 'Select all prompt routers',
          itemSelectionLabel: (_selection, router) => `Select ${router.name}`,
          tableLabel: 'Configured prompt routers',
        }}
        header={
          <Header
            info={<InfoLink topic="Configured prompt routers" />}
            description="Configure your own router by choosing specific models and routing criteria."
            actions={
              <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                <LastUpdated timestamp={dataUpdatedAt} />
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh prompt routers"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <ButtonDropdown
                  disabled={selected.length === 0}
                  items={[{ id: 'delete', text: 'Delete' }]}
                  onItemClick={({ detail }) => {
                    if (detail.id === 'delete') setDeletingRouters(selected);
                  }}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(inferencePaths.createRouter)}>
                  Configure prompt router
                </Button>
              </SpaceBetween>
            }
          >
            Configured prompt routers
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find prompt routers"
            filteringAriaLabel="Find prompt routers"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber} of all pages`,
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
      {deletingRouters.length > 0 && (
        <DeletePromptRoutersModal
          routers={deletingRouters}
          onDismiss={() => setDeletingRouters([])}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}

/**
 * The console's default router cards without their selection: "Open in playground" is left out
 * because Converse refuses router ARNs in the emulator.
 */
export function DefaultRoutersCards() {
  const { data: routers, error, isPending, refetch, dataUpdatedAt } = usePromptRouters('default');
  const names = useModelNames();

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Cards
        items={routers ?? []}
        trackBy="arn"
        loading={isPending}
        loadingText="Loading prompt routers"
        header={
          <Header
            counter={`(${routers?.length ?? 0})`}
            description="Bedrock offers pre-configured prompt routers for different model providers."
            actions={<LastUpdated timestamp={dataUpdatedAt} />}
          >
            Default routers
          </Header>
        }
        cardDefinition={{
          header: (router) => <RouterNameLink router={router} />,
          sections: [
            {
              id: 'models',
              header: 'Routing models',
              content: (router) => formatRouterModels(router, names),
            },
            {
              id: 'routingCriteria',
              header: 'Routing criteria',
              content: formatRoutingCriteria,
            },
          ],
        }}
        empty={
          <EmptyState title="No default routers" description="There are currently no resources." />
        }
      />
    </SpaceBetween>
  );
}
