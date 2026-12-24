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
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { lambdaPaths } from '../lambda-paths';
import { useAliases } from '../lambda-queries';
import type { FunctionAlias } from '../lambda-types';
import { formatAliasVersions } from './alias-format';
import { DeleteAliasModal } from './DeleteAliasModal';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'aliases';

export interface AliasesTabProps {
  functionName: string;
}

export function AliasesTab({ functionName }: AliasesTabProps) {
  const navigate = useNavigate();
  const { data: aliases, error, isPending, isFetching, refetch } = useAliases(functionName);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // The name stays here, not in the selection: the list refetch drops the deleted alias before the
  // modal reports success
  const [deletingAlias, setDeletingAlias] = useState<string | null>(null);
  const goToCreate = () => navigate(lambdaPaths.createAlias(functionName));

  const columns: TableProps.ColumnDefinition<FunctionAlias>[] = [
    {
      id: 'name',
      header: 'Name',
      cell: (item) => (
        <RouterLink href={lambdaPaths.alias(functionName, item.name)}>{item.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    { id: 'versions', header: 'Versions', cell: formatAliasVersions },
    {
      id: 'description',
      header: 'Description',
      cell: (item) => item.description || EMPTY_VALUE,
      sortingField: 'description',
    },
  ];

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(aliases ?? [], {
      filtering: {
        filteringFunction: (item, text) =>
          `${item.name} ${item.description}`.toLowerCase().includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No aliases"
            description="This function does not have any aliases"
            action={<Button onClick={goToCreate}>Create alias</Button>}
          />
        ),
        noMatch: <EmptyState title="No matches" description="No aliases match the search." />,
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name' },
    });
  const selected = aliases?.find(({ name }) => name === collectionProps.selectedItems?.[0]?.name);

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
        columnDefinitions={columns}
        selectionType="single"
        trackBy="name"
        loading={isPending}
        loadingText="Loading aliases"
        ariaLabels={{
          tableLabel: 'Aliases',
          selectionGroupLabel: 'Alias selection',
          itemSelectionLabel: (_selection, item) => `Select ${item.name}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${aliases?.length ?? 0})`}
            info={<InfoLink topic="Aliases" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh aliases"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!selected}
                  onClick={() =>
                    selected && navigate(lambdaPaths.editAlias(functionName, selected.name))
                  }
                >
                  Edit
                </Button>
                <Button
                  disabled={!selected}
                  onClick={() => setDeletingAlias(selected?.name ?? null)}
                >
                  Delete
                </Button>
                <Button onClick={goToCreate}>Create alias</Button>
              </SpaceBetween>
            }
          >
            Aliases
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search by attributes or search by keyword"
            filteringAriaLabel="Search aliases"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deletingAlias && (
        <DeleteAliasModal
          functionName={functionName}
          aliasName={deletingAlias}
          onDismiss={() => setDeletingAlias(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
