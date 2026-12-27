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
import { BoldEmptyState } from '../components/BoldEmptyState';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { matchesAny, PAGINATION_LABELS } from '../components/table-labels';
import { utcOffsetLabel } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useConfigurationBundles, useDeleteConfigurationBundle } from '../tools-queries';
import type { ConfigurationBundleSummary } from '../tools-types';
import { matchCountText } from '../../../../utils/match-count';

function bundleColumns(): TableProps.ColumnDefinition<ConfigurationBundleSummary>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      cell: (bundle) => <RouterLink href={toolsPaths.bundle(bundle.id)}>{bundle.name}</RouterLink>,
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'description',
      header: 'Description',
      cell: (bundle) => bundle.description ?? EMPTY_VALUE,
      sortingField: 'description',
    },
    { id: 'id', header: 'Bundle ID', cell: (bundle) => bundle.id, sortingField: 'id' },
    {
      id: 'createdAt',
      header: `Creation time (${utcOffsetLabel()})`,
      cell: (bundle) => formatDateTime(bundle.createdAt),
      sortingField: 'createdAt',
    },
  ];
}

export function ConfigurationBundlesTable() {
  const { data: bundles, error, isPending, refetch } = useConfigurationBundles();
  const deleteBundle = useDeleteConfigurationBundle();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingBundle, setDeletingBundle] = useState<ConfigurationBundleSummary | null>(null);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(bundles ?? [], {
      filtering: {
        filteringFunction: (bundle, text) =>
          matchesAny([bundle.name, bundle.id, bundle.description], text),
        empty: <BoldEmptyState title="No configuration bundles found" />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="No configuration bundles match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      // Name ascending, as the console sorts them
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'id', keepSelection: true },
    });
  const [selected] = currentSelection(bundles, collectionProps.selectedItems, ({ id }) => id);

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="configuration bundles"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={bundleColumns()}
        variant="container"
        resizableColumns
        selectionType="single"
        trackBy="id"
        loading={isPending}
        loadingText="Loading configuration bundles"
        ariaLabels={{
          selectionGroupLabel: 'Configuration bundle selection',
          itemSelectionLabel: (_selection, bundle) => `Select ${bundle.name}`,
          tableLabel: 'Configuration bundles',
        }}
        header={
          <Header
            counter={`(${bundles?.length ?? 0})`}
            info={<InfoLink topic="Configuration bundles" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!selected}
                  onClick={() => selected && navigate(toolsPaths.editBundle(selected.id))}
                >
                  Edit
                </Button>
                <Button disabled={!selected} onClick={() => setDeletingBundle(selected ?? null)}>
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(toolsPaths.createBundle)}>
                  Create configuration bundle
                </Button>
              </SpaceBetween>
            }
          >
            Configuration bundles
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find configuration bundle"
            filteringAriaLabel="Find configuration bundle"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="configuration bundles"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deletingBundle && (
        <DeleteResourceModal
          label="configuration bundle"
          title="Configuration bundle"
          name={deletingBundle.name}
          isDeleting={deleteBundle.isPending}
          deleteResource={() => deleteBundle.mutateAsync(deletingBundle.id)}
          onDismiss={() => setDeletingBundle(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
