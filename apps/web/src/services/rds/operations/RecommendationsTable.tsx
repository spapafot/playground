import { type PropertyFilterProperty, useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import DateRangePicker, {
  type DateRangePickerProps,
} from '@cloudscape-design/components/date-range-picker';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { type ReactNode, useMemo, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { type SplitPanelDefinition, useSplitPanel } from '../../../shell/split-panel';
import { DATE_LOCALE } from '../../../utils/date-locale';
import { formatDateTime } from '../../../utils/format';
import { PROPERTY_FILTER_I18N_STRINGS } from '../../ec2/components/use-ec2-collection';
import { formatCounter, NoMatch, PAGINATION_LABELS } from '../groups/components/table-parts';
import type { DatabaseKind } from '../rds-paths';
import {
  capitalize,
  compareSeverity,
  RECOMMENDATION_STATUSES,
  type RecommendationStatusFilter,
  toStatusFilter,
} from './operations-format';
import { useAccountRecommendations } from './operations-queries';
import type { AccountRecommendation } from './operations-types';
import { RecommendationDetails, ResourceLink, SeverityIndicator } from './RecommendationDetails';
import {
  DATE_RANGE_I18N_STRINGS,
  DEFAULT_RANGE,
  isInRange,
  isValidRange,
  matchesStatus,
  RELATIVE_RANGES,
} from './recommendations-filter';

const RESOURCE_LABEL = 'recommendations';

/** A recommendation with the flat fields the property filter matches. */
interface RecommendationRow extends AccountRecommendation {
  resourceId: string;
}

const STATUS_OPTIONS: SelectProps.Option[] = [
  ...RECOMMENDATION_STATUSES.map((status) => ({ value: status, label: capitalize(status) })),
  { value: 'all', label: 'All' },
];

const RESOURCE_PROPERTY = 'resourceId';
const FILTERING_PROPERTIES: PropertyFilterProperty[] = [
  {
    key: 'severity',
    propertyLabel: 'Severity',
    groupValuesLabel: 'Severity values',
    operators: ['=', '!='],
  },
  {
    key: 'category',
    propertyLabel: 'Category',
    groupValuesLabel: 'Category values',
    operators: ['=', '!='],
  },
  {
    key: RESOURCE_PROPERTY,
    propertyLabel: 'Resource identifier',
    groupValuesLabel: 'Resource identifier values',
    operators: ['=', '!=', ':', '!:'],
  },
  {
    key: 'typeDetection',
    propertyLabel: 'Detection',
    groupValuesLabel: 'Detection values',
    operators: [':', '!:'],
  },
  {
    key: 'typeRecommendation',
    propertyLabel: 'Recommendation',
    groupValuesLabel: 'Recommendation values',
    operators: [':', '!:'],
  },
];

// The default sort; the table matches the sorted column by reference
const SEVERITY_COLUMN: TableProps.ColumnDefinition<RecommendationRow> = {
  id: 'severity',
  header: 'Severity',
  cell: (row) => <SeverityIndicator severity={row.severity} />,
  sortingComparator: compareSeverity,
};

const RESOURCE_COLUMN = 'resource';
const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<RecommendationRow>[] = [
  SEVERITY_COLUMN,
  {
    id: 'detection',
    header: 'Detection',
    cell: (row) => row.typeDetection ?? EMPTY_VALUE,
    isRowHeader: true,
  },
  {
    id: 'recommendation',
    header: 'Recommendation',
    cell: (row) => row.typeRecommendation ?? EMPTY_VALUE,
  },
  {
    id: 'impact',
    header: 'Impact',
    cell: (row) => row.impact ?? EMPTY_VALUE,
    sortingField: 'impact',
  },
  {
    id: 'category',
    header: 'Category',
    cell: (row) => capitalize(row.category),
    sortingField: 'category',
  },
  {
    id: 'startTime',
    header: 'Start time',
    cell: (row) => formatDateTime(row.createdTime),
    sortingField: 'createdTime',
  },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: (row) => formatDateTime(row.updatedTime),
    sortingField: 'updatedTime',
  },
  {
    id: RESOURCE_COLUMN,
    header: 'Resource identifier',
    cell: (row) => <ResourceLink recommendation={row} />,
    sortingField: 'resourceId',
  },
];

function toRow(recommendation: AccountRecommendation): RecommendationRow {
  return { ...recommendation, resourceId: recommendation.resource?.id ?? '' };
}

function splitPanelFor(selected: readonly RecommendationRow[]): SplitPanelDefinition {
  const [only] = selected;
  if (selected.length === 1 && only) {
    return {
      header: only.typeDetection ?? only.id,
      content: <RecommendationDetails recommendation={only} />,
    };
  }
  return {
    header: `${selected.length} recommendations selected`,
    content: <Box color="text-status-inactive">Select a recommendation to see its details.</Box>,
  };
}

function emptyTitles(status: RecommendationStatusFilter): { title: string; description: string } {
  if (status === 'all') {
    return {
      title: 'No recommendations',
      description: 'There are no recommendations for the given time range.',
    };
  }
  return {
    title: `No ${status} recommendations`,
    description: `There are no ${status} recommendations for the given time range.`,
  };
}

interface RecommendationsTableProps {
  /** Only the recommendations of this database; without it those of the account. */
  resource?: { kind: DatabaseKind; id: string };
  /** The page's title is an h1; the tab of a database has an h2. */
  headingTag?: 'h1' | 'h2';
  info?: ReactNode;
  description?: string;
}

/**
 * Read-only: ModifyDBRecommendation (Apply, Dismiss) is a stub. "View details" opens the split
 * panel with the selected recommendation (docs/screens/rds-operations.md "Recommendations").
 */
export function RecommendationsTable({
  resource,
  headingTag = 'h2',
  info,
  description,
}: RecommendationsTableProps) {
  const { data, error, isPending, refetch } = useAccountRecommendations();
  const [status, setStatus] = useState<RecommendationStatusFilter>('active');
  const [range, setRange] = useState<DateRangePickerProps.Value | null>(DEFAULT_RANGE);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const resourceKind = resource?.kind;
  const resourceId = resource?.id;

  const rows = useMemo(() => {
    const now = new Date();
    return (data ?? [])
      .filter(
        (recommendation) =>
          (!resourceId ||
            (recommendation.resource?.kind === resourceKind &&
              recommendation.resource?.id === resourceId)) &&
          matchesStatus(recommendation, status) &&
          isInRange(recommendation.updatedTime, range, now),
      )
      .map(toRow);
  }, [data, status, range, resourceKind, resourceId]);
  const empty = emptyTitles(status);

  const { items, actions, collectionProps, propertyFilterProps, paginationProps } = useCollection(
    rows,
    {
      propertyFiltering: {
        filteringProperties: resource
          ? FILTERING_PROPERTIES.filter(({ key }) => key !== RESOURCE_PROPERTY)
          : FILTERING_PROPERTIES,
        empty: (
          <EmptyState
            title={empty.title}
            description={empty.description}
            action={
              <Button
                onClick={() => {
                  setStatus('all');
                  setRange(null);
                }}
              >
                View all recommendations
              </Button>
            }
          />
        ),
        noMatch: (
          <NoMatch
            resourceLabel={RESOURCE_LABEL}
            onClear={() => actions.setPropertyFiltering({ tokens: [], operation: 'and' })}
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: SEVERITY_COLUMN } },
      selection: { trackBy: 'id', keepSelection: true },
    },
  );
  const selectedIds = new Set(collectionProps.selectedItems?.map(({ id }) => id));
  const selected = rows.filter(({ id }) => selectedIds.has(id));
  const splitPanel = useSplitPanel(splitPanelFor(selected));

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
        columnDefinitions={
          resource
            ? COLUMN_DEFINITIONS.filter(({ id }) => id !== RESOURCE_COLUMN)
            : COLUMN_DEFINITIONS
        }
        variant="container"
        resizableColumns
        selectionType="multi"
        trackBy="id"
        loading={isPending}
        loadingText="Loading recommendations"
        ariaLabels={{
          selectionGroupLabel: 'Recommendation selection',
          allItemsSelectionLabel: () => 'Select all recommendations',
          itemSelectionLabel: (_selection, row) =>
            `Select ${row.typeDetection ?? row.id} ${row.resourceId}`,
          tableLabel: 'Recommendations',
        }}
        header={
          <Header
            variant="h2"
            headingTagOverride={headingTag}
            counter={formatCounter(rows.length, selected.length)}
            info={info}
            description={description}
            actions={
              <Button
                variant="primary"
                disabled={selected.length !== 1}
                onClick={() => splitPanel.setOpen(true)}
              >
                View details
              </Button>
            }
          >
            Recommendations
          </Header>
        }
        filter={
          <Grid
            gridDefinition={[
              { colspan: { default: 12, xs: 4 } },
              { colspan: { default: 12, xs: 2 } },
              { colspan: { default: 12, xs: 6 } },
            ]}
          >
            <PropertyFilter
              {...propertyFilterProps}
              i18nStrings={PROPERTY_FILTER_I18N_STRINGS}
              filteringPlaceholder="Filter by text or property (example: Severity)"
              filteringAriaLabel="Filter by text or property (example: Severity)"
              expandToViewport
            />
            <Select
              inlineLabelText="Status"
              selectedOption={STATUS_OPTIONS.find((option) => option.value === status) ?? null}
              options={STATUS_OPTIONS}
              onChange={({ detail }) => setStatus(toStatusFilter(detail.selectedOption.value))}
            />
            <SpaceBetween direction="horizontal" size="s" alignItems="center">
              <Box>Last modified</Box>
              <DateRangePicker
                locale={DATE_LOCALE}
                value={range}
                onChange={({ detail }) => setRange(detail.value)}
                relativeOptions={RELATIVE_RANGES}
                isValidRange={isValidRange}
                i18nStrings={DATE_RANGE_I18N_STRINGS}
                placeholder="Filter by last modified date"
                expandToViewport
              />
            </SpaceBetween>
          </Grid>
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
    </SpaceBetween>
  );
}
