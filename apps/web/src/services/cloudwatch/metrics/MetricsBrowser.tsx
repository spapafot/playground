import { useCollection } from '@cloudscape-design/collection-hooks';
import BreadcrumbGroup from '@cloudscape-design/components/breadcrumb-group';
import Cards from '@cloudscape-design/components/cards';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState, type ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TablePreferences } from '../../../components/TablePreferences';
import { ActionLink } from '../../../components/ActionLink';
import {
  BROWSE_ROOT,
  dimensionSetLabel,
  dimensionValue,
  groupByDimensionSet,
  groupByNamespace,
  metricKey,
  metricsAtLocation,
  namespaceLabel,
  type BrowseLocation,
} from './metrics-model';
import type { MetricSummary } from './metrics-types';

import './metrics.css';

/** The console's metric table holds 100 rows a page ("1 of 107 visible" over two pages). */
const METRICS_PAGE_SIZE = 100;
const METRICS_PAGE_SIZE_OPTIONS = [25, 50, 100];
const RESOURCE_LABEL = 'metrics';
const ROOT_SEARCH_LABEL = 'Filter by any metric, dimension, resource id or account id';
const TABLE_SEARCH_PLACEHOLDER = 'Search for any metric, dimension, resource id or account id';
const BREADCRUMB_ROOT_HREF = '#all';
const BREADCRUMB_NAMESPACE_HREF = '#namespace';
const CARDS_PER_ROW = [{ cards: 1 }, { minWidth: 500, cards: 2 }, { minWidth: 800, cards: 4 }];

interface MetricsBrowserProps {
  metrics: readonly MetricSummary[];
  isLoading: boolean;
  error: ApiError | null;
  onRetry: () => void;
  location: BrowseLocation;
  onLocationChange: (location: BrowseLocation) => void;
  searchText: string;
  onSearchTextChange: (searchText: string) => void;
  /** Multi on the Metrics page; single in the alarm's Select metric dialog. */
  selectionType: 'multi' | 'single';
  selectedMetrics: readonly MetricSummary[];
  onSelectionChange: (metrics: MetricSummary[]) => void;
  /** Buttons beside the search, such as "Graph with SQL" and "Graph search". */
  actions?: ReactNode;
}

interface CountCard {
  id: string;
  label: string;
  metricCount: number;
  location: BrowseLocation;
}

function CountCards({
  items,
  ariaLabel,
  empty,
  onOpen,
}: {
  items: CountCard[];
  ariaLabel: string;
  empty: ReactNode;
  onOpen: (location: BrowseLocation) => void;
}) {
  return (
    <Cards
      items={items}
      trackBy="id"
      ariaLabels={{ cardsLabel: ariaLabel, itemSelectionLabel: () => '', selectionGroupLabel: '' }}
      cardsPerRow={CARDS_PER_ROW}
      empty={empty}
      cardDefinition={{
        // The console puts the name and the metric count on one line
        header: (card) => (
          <span className="lc-cw-count-card">
            <ActionLink ariaLabel={card.label} onClick={() => onOpen(card.location)}>
              {card.label}
            </ActionLink>
            <ActionLink
              ariaLabel={`${card.label}, ${card.metricCount} metrics`}
              onClick={() => onOpen(card.location)}
            >
              {card.metricCount.toLocaleString('en-US')}
            </ActionLink>
          </span>
        ),
      }}
    />
  );
}

/**
 * The console's Browse tab: namespace cards, then the namespace's dimension sets, then a table
 * of the metrics in one set. Selecting rows graphs them (or picks the alarm metric).
 */
export function MetricsBrowser({
  metrics,
  isLoading,
  error,
  onRetry,
  location,
  onLocationChange,
  searchText,
  onSearchTextChange,
  selectionType,
  selectedMetrics,
  onSelectionChange,
  actions,
}: MetricsBrowserProps) {
  const [pageSize, setPageSize] = useState(METRICS_PAGE_SIZE);
  const visibleMetrics = metricsAtLocation(metrics, location, searchText);
  const isTableLevel = location.namespace !== null && location.dimensionSetKey !== null;
  const dimensionNames =
    isTableLevel && location.dimensionSetKey ? location.dimensionSetKey.split(',') : [];

  const { items, collectionProps, paginationProps } = useCollection(
    isTableLevel ? visibleMetrics : [],
    {
      pagination: { pageSize },
      sorting: {},
    },
  );

  const selectedKeys = new Set(selectedMetrics.map(metricKey));
  const selectedItems = visibleMetrics.filter((metric) => selectedKeys.has(metricKey(metric)));

  function changeSelection(nextSelected: readonly MetricSummary[]): void {
    if (selectionType === 'single') {
      onSelectionChange([...nextSelected]);
      return;
    }
    // Selections made in other namespaces stay graphed while this table changes its own rows
    const visibleKeys = new Set(visibleMetrics.map(metricKey));
    onSelectionChange([
      ...selectedMetrics.filter((metric) => !visibleKeys.has(metricKey(metric))),
      ...nextSelected,
    ]);
  }

  function followBreadcrumb(href: string): void {
    if (href === BREADCRUMB_ROOT_HREF) {
      onLocationChange(BROWSE_ROOT);
    } else if (href === BREADCRUMB_NAMESPACE_HREF) {
      onLocationChange({ namespace: location.namespace, dimensionSetKey: null });
    }
  }

  const breadcrumbs =
    location.namespace === null
      ? []
      : [
          { text: 'All', href: BREADCRUMB_ROOT_HREF },
          { text: namespaceLabel(location.namespace), href: BREADCRUMB_NAMESPACE_HREF },
          ...(location.dimensionSetKey === null
            ? []
            : [
                {
                  text: dimensionSetLabel(location.namespace, location.dimensionSetKey),
                  href: '#dimensions',
                },
              ]),
        ];

  const searchLabel = location.namespace === null ? ROOT_SEARCH_LABEL : 'Filter metrics';
  const searchPlaceholder =
    location.namespace === null ? ROOT_SEARCH_LABEL : TABLE_SEARCH_PLACEHOLDER;

  const noMetrics = (
    <EmptyState
      title="No metrics"
      description={
        searchText
          ? 'No metrics match the search.'
          : 'Metrics appear here once an application or AWS service publishes them.'
      }
    />
  );

  function renderLevel() {
    if (location.namespace === null) {
      return (
        <CountCards
          ariaLabel="Namespaces"
          empty={noMetrics}
          onOpen={onLocationChange}
          items={groupByNamespace(visibleMetrics).map((group) => ({
            id: group.namespace,
            label: group.label,
            metricCount: group.metricCount,
            location: { namespace: group.namespace, dimensionSetKey: null },
          }))}
        />
      );
    }
    if (!isTableLevel) {
      const namespace = location.namespace;
      return (
        <CountCards
          ariaLabel="Dimensions"
          empty={noMetrics}
          onOpen={onLocationChange}
          items={groupByDimensionSet(namespace, visibleMetrics).map((group) => ({
            id: group.key,
            label: group.label,
            metricCount: group.metricCount,
            location: { namespace, dimensionSetKey: group.key },
          }))}
        />
      );
    }
    const columns: TableProps.ColumnDefinition<MetricSummary>[] = [
      ...dimensionNames.map((name) => ({
        id: `dimension-${name}`,
        header: name,
        cell: (metric: MetricSummary) => dimensionValue(metric, name),
        sortingComparator: (first: MetricSummary, second: MetricSummary) =>
          dimensionValue(first, name).localeCompare(dimensionValue(second, name)),
      })),
      {
        id: 'metricName',
        header: 'Metric name',
        cell: (metric) => metric.metricName,
        sortingField: 'metricName',
        isRowHeader: true,
      },
    ];
    return (
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columns}
        trackBy={metricKey}
        variant="embedded"
        selectionType={selectionType}
        selectedItems={selectedItems}
        onSelectionChange={({ detail }) => changeSelection(detail.selectedItems)}
        empty={noMetrics}
        ariaLabels={{
          tableLabel: 'Metrics',
          selectionGroupLabel: 'Metric selection',
          allItemsSelectionLabel: () => `${items.length} of ${visibleMetrics.length} visible`,
          itemSelectionLabel: (_selection, metric) => metric.metricName,
        }}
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
            pageSizeOptions={METRICS_PAGE_SIZE_OPTIONS}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
    );
  }

  return (
    <SpaceBetween size="s">
      {error && <ResourceErrorAlert error={error} resourceLabel="metrics" onRetry={onRetry} />}
      {breadcrumbs.length > 0 && (
        <BreadcrumbGroup
          ariaLabel="Metric namespace path"
          items={breadcrumbs}
          onFollow={(event) => {
            event.preventDefault();
            followBreadcrumb(event.detail.href);
          }}
        />
      )}
      <div className="lc-cw-metrics-search-row">
        <div className="lc-cw-metrics-search">
          <TextFilter
            filteringText={searchText}
            filteringPlaceholder={searchPlaceholder}
            filteringAriaLabel={searchLabel}
            onChange={({ detail }) => onSearchTextChange(detail.filteringText)}
          />
        </div>
        {actions}
      </div>
      {isLoading ? <LoadingState text="Loading metrics" /> : renderLevel()}
    </SpaceBetween>
  );
}
