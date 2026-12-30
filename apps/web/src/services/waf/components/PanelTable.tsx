import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { type ReactNode, useRef, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import type { ResourceQuery } from '../../../components/ResourceTable';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { matchCountText } from '../../../utils/match-count';
import { useFocusOfClosedRow } from '../panels/panel-focus';
import { SCOPE_LABELS } from '../waf-labels';
import { wafKeyText } from '../waf-paths';
import type { WafResource } from '../waf-types';

const ALL_SCOPES: SelectProps.Option = { value: 'ALL', label: 'CloudFront (Global) and Regional' };
const SCOPE_OPTIONS: SelectProps.Option[] = [
  ALL_SCOPES,
  { value: 'CLOUDFRONT', label: SCOPE_LABELS.CLOUDFRONT },
  { value: 'REGIONAL', label: SCOPE_LABELS.REGIONAL },
];

interface PanelTableProps<Item extends WafResource> {
  title: string;
  /** What the labels call the resources, for example "rule groups". */
  resourceLabel: string;
  description?: string;
  info?: ReactNode;
  query: ResourceQuery<Item>;
  columnDefinitions: TableProps.ColumnDefinition<Item>[];
  filteringPlaceholder: string;
  /** The row whose panel is open. Choosing another row opens the panel of that one. */
  selected: Item | undefined;
  onSelect: (item: Item) => void;
  actions: ReactNode;
  emptyAction: ReactNode;
}

/** A list whose rows open side panels, with the scope filter of the WAF console. */
export function PanelTable<Item extends WafResource>({
  title,
  resourceLabel,
  description,
  info,
  query: { data, error, isPending, isFetching, refetch },
  columnDefinitions,
  filteringPlaceholder,
  selected,
  onSelect,
  actions,
  emptyAction,
}: PanelTableProps<Item>) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [scope, setScope] = useState<SelectProps.Option>(ALL_SCOPES);
  const isShown = (item: Item) => scope.value === ALL_SCOPES.value || item.scope === scope.value;

  const collection = useCollection(data?.filter(isShown) ?? [], {
    filtering: {
      filteringFunction: (item, filteringText) => {
        const searchText = filteringText.trim().toLowerCase();
        const texts = [item.name, item.id, item.arn, SCOPE_LABELS[item.scope], item.description];
        return texts.some((text) => text?.toLowerCase().includes(searchText));
      },
      empty: (
        <EmptyState
          title={`No ${resourceLabel}`}
          description={`There are no ${resourceLabel} to display.`}
          action={emptyAction}
        />
      ),
      noMatch: (
        <EmptyState
          title="No matches"
          description={`No ${resourceLabel} match the search.`}
          action={<Button onClick={() => collection.actions.setFiltering('')}>Clear filter</Button>}
        />
      ),
    },
    pagination: { pageSize },
    sorting: { defaultState: { sortingColumn: columnDefinitions[0] ?? {} } },
  });

  const list = useRef<HTMLDivElement>(null);
  const selectedKey = selected && wafKeyText(selected);
  useFocusOfClosedRow(
    list,
    collection.items.findIndex((item) => wafKeyText(item) === selectedKey),
  );

  const empty =
    error && !data ? (
      <EmptyState
        title={`Could not load ${resourceLabel}`}
        description="The message above says why."
      />
    ) : (
      collection.collectionProps.empty
    );

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={resourceLabel}
          onRetry={() => void refetch()}
        />
      )}
      <div ref={list}>
        <Table
          {...collection.collectionProps}
          items={collection.items}
          columnDefinitions={columnDefinitions}
          trackBy={wafKeyText}
          selectionType="single"
          selectedItems={selected ? [selected] : []}
          onSelectionChange={({ detail }) => {
            const [item] = detail.selectedItems;
            if (item) onSelect(item);
          }}
          resizableColumns
          loading={isPending}
          loadingText={`Loading ${resourceLabel}`}
          empty={empty}
          enableKeyboardNavigation
          ariaLabels={{
            selectionGroupLabel: `${title} selection`,
            itemSelectionLabel: (_selection, item) => `Select ${item.name}`,
            tableLabel: title,
          }}
          header={
            <Header
              counter={data && `(${data.length})`}
              description={description}
              info={info}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel={`Refresh ${resourceLabel}`}
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  {actions}
                </SpaceBetween>
              }
            >
              {title}
            </Header>
          }
          filter={
            <SpaceBetween direction="horizontal" size="xs" alignItems="end">
              <TextFilter
                {...collection.filterProps}
                filteringPlaceholder={filteringPlaceholder}
                filteringAriaLabel={filteringPlaceholder}
                countText={matchCountText(collection.filteredItemsCount)}
              />
              <Select
                inlineLabelText="Region scope"
                selectedOption={scope}
                options={SCOPE_OPTIONS}
                onChange={({ detail }) => setScope(detail.selectedOption)}
              />
            </SpaceBetween>
          }
          pagination={
            <Pagination
              {...collection.paginationProps}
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
              resourceLabel={resourceLabel}
              onPageSizeChange={setPageSize}
            />
          }
        />
      </div>
    </SpaceBetween>
  );
}
