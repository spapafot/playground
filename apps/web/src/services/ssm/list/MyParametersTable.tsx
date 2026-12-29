import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { PROPERTY_FILTER_I18N_STRINGS } from '../../ec2/components/use-ec2-collection';
import { PAGINATION_LABELS } from '../components/pagination-labels';
import { TierBadge } from '../components/TierBadge';
import { formatGmt } from '../ssm-format';
import { ssmPaths } from '../ssm-paths';
import { useParameters } from '../ssm-queries';
import type { ParameterSummary } from '../ssm-types';
import { DeleteParametersModal } from './DeleteParametersModal';
import {
  EMPTY_QUERY,
  FILTERING_PROPERTIES,
  FREE_TEXT_FILTERING,
  toFilteringOptions,
  toFilters,
} from './parameters-filter';

const TITLE = 'My parameters';

const COLUMNS: TableProps.ColumnDefinition<ParameterSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: ({ name }) => <RouterLink href={ssmPaths.parameter(name)}>{name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
    width: 440,
  },
  {
    id: 'tier',
    header: 'Tier',
    cell: ({ tier }) => <TierBadge tier={tier} />,
    sortingField: 'tier',
    width: 130,
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({ type }) => type ?? EMPTY_VALUE,
    sortingField: 'type',
    width: 150,
  },
  {
    id: 'dataType',
    header: 'Data type',
    cell: ({ dataType }) => dataType ?? EMPTY_VALUE,
    sortingField: 'dataType',
    width: 200,
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: ({ lastModifiedDate }) => formatGmt(lastModifiedDate),
    // ISO dates sort as text
    sortingField: 'lastModifiedDate',
    width: 280,
  },
];

export function MyParametersTable() {
  const navigate = useNavigate();
  const [query, setQuery] = useState(EMPTY_QUERY);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deletingNames, setDeletingNames] = useState<readonly string[] | null>(null);
  // Parameter Store filters, as it knows more than the rows show, such as tags
  const filters = useMemo(() => toFilters(query), [query]);
  const isFiltered = filters.length > 0;
  const { data, error, isPending, isFetching, isPlaceholderData, refetch } = useParameters(filters);
  // The suggestions stay while a filter narrows the rows
  const { data: allParameters } = useParameters([]);
  const filteringOptions = useMemo(() => toFilteringOptions(allParameters ?? []), [allParameters]);

  const { items, collectionProps, paginationProps } = useCollection(data ?? [], {
    pagination: { pageSize },
    sorting: {},
    selection: { trackBy: 'name' },
  });
  // The collection keeps selected rows as they were, also those that a refresh has dropped
  const listedNames = new Set(data?.map((parameter) => parameter.name));
  const selectedItems = (collectionProps.selectedItems ?? []).filter(({ name }) =>
    listedNames.has(name),
  );
  const [firstSelected] = selectedItems;
  const singleName = selectedItems.length === 1 ? firstSelected?.name : undefined;

  const createButton = (
    <Button onClick={() => navigate(ssmPaths.createParameter)}>Create parameter</Button>
  );
  const emptyState = isFiltered ? (
    <EmptyState
      title="No matches"
      description="No parameters match the filters."
      action={<Button onClick={() => setQuery(EMPTY_QUERY)}>Clear filters</Button>}
    />
  ) : (
    <EmptyState
      title="No parameters"
      description="You do not have any parameters in this Region."
      action={createButton}
    />
  );

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="parameters"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        selectedItems={selectedItems}
        columnDefinitions={COLUMNS}
        selectionType="multi"
        trackBy="name"
        resizableColumns
        loading={isPending}
        loadingText="Loading parameters"
        enableKeyboardNavigation
        empty={
          error && !data ? (
            <EmptyState
              title="Could not load parameters"
              description="The message above says why."
            />
          ) : (
            emptyState
          )
        }
        ariaLabels={{
          selectionGroupLabel: 'Parameters selection',
          allItemsSelectionLabel: () => 'Select all parameters',
          itemSelectionLabel: (_selection, { name }) => `Select ${name}`,
          tableLabel: TITLE,
        }}
        header={
          <Header
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh parameters"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={singleName === undefined}
                  onClick={() => singleName && navigate(ssmPaths.parameter(singleName))}
                >
                  View details
                </Button>
                <Button
                  disabled={singleName === undefined}
                  onClick={() => singleName && navigate(ssmPaths.editParameter(singleName))}
                >
                  Edit
                </Button>
                <Button
                  disabled={selectedItems.length === 0}
                  onClick={() => setDeletingNames(selectedItems.map(({ name }) => name))}
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(ssmPaths.createParameter)}>
                  Create parameter
                </Button>
              </SpaceBetween>
            }
          >
            {TITLE}
          </Header>
        }
        filter={
          <PropertyFilter
            query={query}
            onChange={({ detail }) => setQuery(detail)}
            filteringProperties={FILTERING_PROPERTIES}
            filteringOptions={filteringOptions}
            freeTextFiltering={FREE_TEXT_FILTERING}
            readOnlyOperations
            filteringPlaceholder="Filter parameters"
            filteringAriaLabel="Filter parameters"
            i18nStrings={PROPERTY_FILTER_I18N_STRINGS}
            countText={isFiltered && !isPlaceholderData ? matchCountText(data?.length) : undefined}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="parameters"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deletingNames && (
        <DeleteParametersModal names={deletingNames} onDismiss={() => setDeletingNames(null)} />
      )}
    </SpaceBetween>
  );
}
