import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Cards from '@cloudscape-design/components/cards';
import DateRangePicker, {
  type DateRangePickerProps,
} from '@cloudscape-design/components/date-range-picker';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TextFilter from '@cloudscape-design/components/text-filter';
import Tiles from '@cloudscape-design/components/tiles';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { DATE_LOCALE } from '../../../utils/date-locale';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { formatEngine } from '../rds-format';
import { useDbInstances } from '../rds-queries';
import type { DbInstance } from '../rds-types';
import { connectionsKeys } from './connections-queries';
import type { InsightsWindow } from './connections-types';
import { InstanceDashboard } from './insights/InstanceDashboard';
import {
  CUSTOM_RANGE_ID,
  customWindow,
  DEFAULT_QUICK_RANGE,
  isQuickRangeId,
  nowToTheSecond,
  QUICK_RANGES,
  type QuickRangeId,
  quickWindow,
} from './insights/insights-time-range';
import { PAGINATION_LABELS } from './table-parts';

const CARDS_PAGE_SIZE = 10;
const INSTANCE_VIEW = 'instance';

type RangeState =
  | { kind: 'quick'; id: QuickRangeId; endTime: Date }
  | { kind: 'custom'; startTime: Date | null; endTime: Date | null };

const DATE_RANGE_I18N: DateRangePickerProps.I18nStrings = {
  todayAriaLabel: 'Today',
  nextMonthAriaLabel: 'Next month',
  previousMonthAriaLabel: 'Previous month',
  customRelativeRangeDurationLabel: 'Duration',
  customRelativeRangeDurationPlaceholder: 'Enter duration',
  customRelativeRangeOptionLabel: 'Custom range',
  customRelativeRangeOptionDescription: 'Set a custom range in the past',
  customRelativeRangeUnitLabel: 'Unit of time',
  formatRelativeRange: () => '',
  formatUnit: (unit, value) => (value === 1 ? unit : `${unit}s`),
  dateTimeConstraintText: 'For date, use YYYY/MM/DD. For time, use 24 hr format.',
  relativeModeTitle: 'Relative range',
  absoluteModeTitle: 'Absolute range',
  relativeRangeSelectionHeading: 'Choose a range',
  startDateLabel: 'Start date',
  endDateLabel: 'End date',
  startTimeLabel: 'Start time',
  endTimeLabel: 'End time',
  clearButtonLabel: 'Clear and dismiss',
  cancelButtonLabel: 'Cancel',
  applyButtonLabel: 'Apply',
};

function matchesInstance(instance: DbInstance, filteringText: string): boolean {
  const search = filteringText.trim().toLowerCase();
  return [
    instance.id,
    instance.engine,
    formatEngine(instance.engine),
    instance.clusterId ?? '',
  ].some((field) => field.toLowerCase().includes(search));
}

function windowOf(range: RangeState): InsightsWindow | null {
  if (range.kind === 'quick') return quickWindow(range.id, range.endTime);
  if (!range.startTime || !range.endTime) return null;
  return customWindow(range.startTime, range.endTime);
}

interface TimeRangeControlProps {
  range: RangeState;
  onChange: (range: RangeState) => void;
}

/** "5m 30m 3h 12h Custom", as the capture; Custom opens an absolute date range (convention). */
function TimeRangeControl({ range, onChange }: TimeRangeControlProps) {
  const customValue: DateRangePickerProps.AbsoluteValue | null =
    range.kind === 'custom' && range.startTime && range.endTime
      ? {
          type: 'absolute',
          startDate: range.startTime.toISOString(),
          endDate: range.endTime.toISOString(),
        }
      : null;
  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <SegmentedControl
        label="Date time range"
        selectedId={range.kind === 'quick' ? range.id : CUSTOM_RANGE_ID}
        options={[
          ...QUICK_RANGES.map((option) => ({
            id: option.id,
            text: option.label,
          })),
          { id: CUSTOM_RANGE_ID, text: 'Custom' },
        ]}
        onChange={({ detail }) => {
          if (isQuickRangeId(detail.selectedId)) {
            onChange({ kind: 'quick', id: detail.selectedId, endTime: nowToTheSecond() });
          } else {
            onChange({ kind: 'custom', startTime: null, endTime: null });
          }
        }}
      />
      {range.kind === 'custom' && (
        <DateRangePicker
          locale={DATE_LOCALE}
          rangeSelectorMode="absolute-only"
          value={customValue}
          placeholder="Choose a date and time range"
          relativeOptions={[]}
          isValidRange={(value) =>
            value?.type === 'absolute' && value.startDate && value.endDate
              ? new Date(value.startDate) < new Date(value.endDate)
                ? { valid: true }
                : { valid: false, errorMessage: 'The start must be before the end.' }
              : { valid: false, errorMessage: 'Choose a start and an end.' }
          }
          i18nStrings={DATE_RANGE_I18N}
          onChange={({ detail }) => {
            const value = detail.value;
            onChange(
              value?.type === 'absolute'
                ? {
                    kind: 'custom',
                    startTime: new Date(value.startDate),
                    endTime: new Date(value.endDate),
                  }
                : { kind: 'custom', startTime: null, endTime: null },
            );
          }}
        />
      )}
    </SpaceBetween>
  );
}

/** CloudWatch Database Insights, Database Instance view (captured). */
export function DatabaseInsightsPage() {
  const instances = useDbInstances();
  const queryClient = useQueryClient();
  const [range, setRange] = useState<RangeState>(() => ({
    kind: 'quick',
    id: DEFAULT_QUICK_RANGE,
    endTime: nowToTheSecond(),
  }));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { items, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(instances.data ?? [], {
      filtering: { filteringFunction: matchesInstance },
      pagination: { pageSize: CARDS_PAGE_SIZE },
      sorting: { defaultState: { sortingColumn: { sortingField: 'id' } } },
    });
  const allInstances = instances.data ?? [];
  const selected = allInstances.find((instance) => instance.id === selectedId) ?? items[0] ?? null;
  const timeWindow = windowOf(range);

  function refresh(): void {
    if (range.kind === 'quick') setRange({ ...range, endTime: nowToTheSecond() });
    void queryClient.invalidateQueries({ queryKey: connectionsKeys.insights });
    void instances.refetch();
  }

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs" alignItems="center">
            <TimeRangeControl range={range} onChange={setRange} />
            <Button iconName="refresh" ariaLabel="Refresh" onClick={refresh} />
          </SpaceBetween>
        }
      >
        Database Insights
      </Header>
      {instances.error && (
        <ResourceErrorAlert
          error={instances.error}
          resourceLabel="DB instances"
          onRetry={() => void instances.refetch()}
        />
      )}
      <Grid
        gridDefinition={[{ colspan: { default: 12, m: 4 } }, { colspan: { default: 12, m: 8 } }]}
      >
        <SpaceBetween size="l">
          <SpaceBetween size="l">
            <ExpandableSection headerText="Database Views" defaultExpanded>
              <Tiles
                ariaLabel="Dashboard navigation"
                value={INSTANCE_VIEW}
                items={[{ value: INSTANCE_VIEW, label: 'Database Instance' }]}
                onChange={() => undefined}
              />
            </ExpandableSection>
            <ExpandableSection headerText="Filters" defaultExpanded>
              <FormField
                label="Search by properties and tags"
                description="You can search by tags, clusters, instances and more."
                stretch
              >
                <TextFilter
                  {...filterProps}
                  filteringPlaceholder="Choose"
                  filteringAriaLabel="Search by properties and tags"
                  countText={`${filteredItemsCount ?? 0} ${filteredItemsCount === 1 ? 'match' : 'matches'}`}
                />
              </FormField>
            </ExpandableSection>
            <Cards
              {...collectionProps}
              items={items}
              trackBy="id"
              loading={instances.isPending}
              loadingText="Loading instances"
              selectionType="single"
              selectedItems={selected ? [selected] : []}
              onSelectionChange={({ detail }) => setSelectedId(detail.selectedItems[0]?.id ?? null)}
              ariaLabels={{
                itemSelectionLabel: (_selection, instance) => `Select ${instance.id}`,
                selectionGroupLabel: 'Instance selection',
              }}
              cardDefinition={{
                header: (instance) => instance.id,
                sections: [
                  {
                    id: 'engine',
                    header: 'Engine',
                    content: (instance) => formatEngine(instance.engine),
                  },
                  {
                    id: 'status',
                    header: 'Status',
                    content: (instance) => <RdsStatusIndicator status={instance.status} />,
                  },
                ],
              }}
              cardsPerRow={[{ cards: 1 }]}
              variant="full-page"
              pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
              empty={
                <Box textAlign="center" color="inherit">
                  <b>No instances found</b>
                </Box>
              }
            />
          </SpaceBetween>
        </SpaceBetween>
        <SpaceBetween size="l">
          <Header variant="h2">Database Instance Dashboard</Header>
          {selected && timeWindow ? (
            <InstanceDashboard instance={selected} timeWindow={timeWindow} />
          ) : (
            <Box textAlign="center" color="inherit" padding="l">
              <b>{selected ? 'Choose a date and time range' : 'No instances found'}</b>
            </Box>
          )}
        </SpaceBetween>
      </Grid>
    </SpaceBetween>
  );
}
