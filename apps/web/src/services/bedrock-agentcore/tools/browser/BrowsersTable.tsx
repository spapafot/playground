import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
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
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { currentSelection } from '../../components/current-selection';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { matchesAny, PAGINATION_LABELS } from '../components/table-labels';
import { toolDescription, toolName, utcOffsetLabel } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useBrowsers, useDeleteBrowser } from '../tools-queries';
import type { BrowserSummary } from '../tools-types';
import { matchCountText } from '../../../../utils/match-count';

const DESCRIPTION =
  'Create a browser and use any foundation model or popular browser automation frameworks including Playwright, Browser Use to orchestrate actions.';

function browserColumns(): TableProps.ColumnDefinition<BrowserSummary>[] {
  return [
    {
      id: 'name',
      header: 'Tool name',
      cell: (browser) => (
        <RouterLink href={toolsPaths.browserDetails(browser.id)}>{toolName(browser)}</RouterLink>
      ),
      sortingComparator: (first, second) => toolName(first).localeCompare(toolName(second)),
      isRowHeader: true,
    },
    {
      id: 'description',
      header: 'Description',
      cell: toolDescription,
      sortingField: 'description',
    },
    {
      id: 'createdAt',
      header: `Created (${utcOffsetLabel()})`,
      // The console shows no date for the built-in browser
      cell: (browser) => (browser.builtIn ? EMPTY_VALUE : formatDateTime(browser.createdAt)),
      sortingField: 'createdAt',
    },
  ];
}

/** The built-in browser and the custom ones in one table, as the console lists them. */
export function BrowsersTable() {
  const { data: browsers, error, isPending, refetch } = useBrowsers();
  const deleteBrowser = useDeleteBrowser();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingBrowser, setDeletingBrowser] = useState<BrowserSummary | null>(null);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(browsers ?? [], {
      filtering: {
        filteringFunction: (browser, text) =>
          matchesAny([toolName(browser), browser.id, toolDescription(browser)], text),
        empty: <EmptyState title="No browsers" description="There are currently no resources." />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="No browsers match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true },
      },
      selection: { trackBy: 'id', keepSelection: true },
    });
  const [selected] = currentSelection(browsers, collectionProps.selectedItems, ({ id }) => id);
  const deletable = selected && !selected.builtIn ? selected : null;

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="browsers" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={browserColumns()}
        variant="container"
        resizableColumns
        selectionType="single"
        trackBy="id"
        loading={isPending}
        loadingText="Loading browsers"
        ariaLabels={{
          selectionGroupLabel: 'Browser selection',
          itemSelectionLabel: (_selection, browser) => `Select ${toolName(browser)}`,
          tableLabel: 'Browsers',
        }}
        header={
          <Header
            counter={`(${browsers?.length ?? 0})`}
            info={<InfoLink topic="Browser" />}
            description={DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!deletable} onClick={() => setDeletingBrowser(deletable)}>
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(toolsPaths.createBrowser)}>
                  Create
                </Button>
              </SpaceBetween>
            }
          >
            Browser
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find resources"
            filteringAriaLabel="Find resources"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="browsers"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deletingBrowser && (
        <DeleteResourceModal
          label="browser"
          title="Browser"
          name={deletingBrowser.name}
          isDeleting={deleteBrowser.isPending}
          deleteResource={() => deleteBrowser.mutateAsync(deletingBrowser.id)}
          onDismiss={() => setDeletingBrowser(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
