import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Link from '@cloudscape-design/components/link';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { matchCountText } from '../../../utils/match-count';
import { useSampledRequests } from '../waf-queries';
import type { SampledRequest, WafKey } from '../waf-types';
import { SampledRequestDialog } from './SampledRequestDialog';

const ALL_METRICS: SelectProps.Option = { value: '', label: 'All metrics' };

const TIME_COLUMN: TableProps.ColumnDefinition<SampledRequest> = {
  id: 'time',
  header: 'Time',
  cell: ({ timestamp }) => formatDateTime(timestamp),
  sortingField: 'timestamp',
};

/** A long URI or rule name must not push the action and the time out of view. The dialog has it in full. */
const MAX_TEXT_WIDTH = 320;

function toColumnDefinitions(
  onOpen: (request: SampledRequest) => void,
): TableProps.ColumnDefinition<SampledRequest>[] {
  return [
    {
      id: 'metricName',
      header: 'Metric name',
      cell: ({ metricName }) => metricName,
      sortingField: 'metricName',
      isRowHeader: true,
      maxWidth: MAX_TEXT_WIDTH,
    },
    {
      id: 'clientIp',
      header: 'Source IP',
      cell: ({ clientIp }) => clientIp,
      sortingField: 'clientIp',
    },
    {
      id: 'uri',
      header: 'URI',
      cell: (request) => (
        <Link
          variant="secondary"
          ariaLabel={`Show the request ${request.method} ${request.uri}`}
          onFollow={(event) => {
            event.preventDefault();
            onOpen(request);
          }}
        >
          {request.uri}
        </Link>
      ),
      sortingField: 'uri',
      maxWidth: MAX_TEXT_WIDTH,
    },
    {
      id: 'ruleWithinRuleGroup',
      header: 'Rule inside rule group',
      cell: ({ ruleWithinRuleGroup }) => ruleWithinRuleGroup ?? EMPTY_VALUE,
      sortingField: 'ruleWithinRuleGroup',
      maxWidth: MAX_TEXT_WIDTH,
    },
    { id: 'action', header: 'Action', cell: ({ action }) => action, sortingField: 'action' },
    TIME_COLUMN,
  ];
}

function searchTextOf(request: SampledRequest): string {
  const { metricName, clientIp, country, method, uri, action, ruleWithinRuleGroup } = request;
  return [metricName, clientIp, country, method, uri, action, ruleWithinRuleGroup]
    .concat(request.labels)
    .join(' ');
}

/** The samples of the last 3 hours. */
export function SampledRequestsTable({ webAclKey }: { webAclKey: WafKey }) {
  const { data, error, isPending, isFetching, refetch } = useSampledRequests(webAclKey);
  const [metric, setMetric] = useState(ALL_METRICS);
  const [openRequest, setOpenRequest] = useState<SampledRequest | null>(null);
  const columnDefinitions = useMemo(() => toColumnDefinitions(setOpenRequest), []);
  const metricNames = [...new Set((data ?? []).map(({ metricName }) => metricName))].sort();
  const shown = (data ?? []).filter(
    ({ metricName }) => !metric.value || metricName === metric.value,
  );

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(shown, {
      filtering: {
        filteringFunction: (request, filteringText) => {
          const text = searchTextOf(request).toLowerCase();
          return text.includes(filteringText.trim().toLowerCase());
        },
        // "No sampled requests" would be wrong when they could not be read
        empty: error ? (
          <EmptyState
            title="Could not load the sampled requests"
            description="The message above says why."
          />
        ) : (
          <EmptyState
            title="No sampled requests"
            description="AWS WAF keeps samples for 3 hours, of the rules that have sampled requests turned on."
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No sampled requests match the search."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize: DEFAULT_PAGE_SIZE },
      sorting: { defaultState: { sortingColumn: TIME_COLUMN, isDescending: true } },
    });

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="the sampled requests"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        variant="embedded"
        items={items}
        columnDefinitions={columnDefinitions}
        loading={isPending}
        loadingText="Loading sampled requests"
        enableKeyboardNavigation
        ariaLabels={{ tableLabel: 'Sampled requests' }}
        filter={
          <SpaceBetween direction="horizontal" size="xs" alignItems="end">
            <Select
              inlineLabelText="Metric name"
              selectedOption={metric}
              options={[ALL_METRICS, ...metricNames.map((name) => ({ value: name, label: name }))]}
              onChange={({ detail }) => setMetric(detail.selectedOption)}
            />
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Search requests"
              filteringAriaLabel="Search requests"
              countText={matchCountText(filteredItemsCount)}
            />
            <Button
              iconName="refresh"
              ariaLabel="Refresh sampled requests"
              loading={isFetching && !isPending}
              onClick={() => void refetch()}
            />
          </SpaceBetween>
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber}`,
            }}
          />
        }
      />
      {openRequest && (
        <SampledRequestDialog request={openRequest} onDismiss={() => setOpenRequest(null)} />
      )}
    </SpaceBetween>
  );
}
