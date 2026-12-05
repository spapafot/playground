import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ALARM_STATE_SEARCH_PARAM, cloudwatchPaths } from '../cloudwatch-paths';
import { formatUtcDateTime } from '../metrics/metrics-format';
import {
  ALARM_STATE_DISPLAY,
  ALARM_STATES,
  alarmStateDisplay,
  formatActionsStatus,
  formatConditions,
  isAlarmState,
} from './alarm-format';
import { useAlarms, useSetAlarmActionsEnabled } from './alarms-queries';
import type { AlarmSummary } from './alarms-types';
import { DeleteAlarmsModal } from './DeleteAlarmsModal';

import '../logs/logs.css';

const RESOURCE_LABEL = 'alarms';
const DELETE_ACTION = 'delete';
const ENABLE_ACTIONS = 'enable-actions';
const DISABLE_ACTIONS = 'disable-actions';
const ALL_ALARMS_OPTION = 'all';
const NO_SELECTION_REASON = 'This action requires an alarm selection.';
const NAME_COLUMN_WIDTH = 320;
const STATE_UPDATE_COLUMN_WIDTH = 230;

const QUICK_FILTER_OPTIONS: SelectProps.Option[] = [
  { value: ALL_ALARMS_OPTION, label: 'All alarms' },
  ...ALARM_STATES.map((state) => ({ value: state, label: ALARM_STATE_DISPLAY[state].label })),
];

const COLUMNS: TableProps.ColumnDefinition<AlarmSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (alarm) => <RouterLink href={cloudwatchPaths.alarm(alarm.name)}>{alarm.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
    width: NAME_COLUMN_WIDTH,
  },
  {
    id: 'state',
    header: 'State',
    cell: (alarm) => {
      const display = alarmStateDisplay(alarm.state);
      return <StatusIndicator type={display.statusType}>{display.label}</StatusIndicator>;
    },
    sortingField: 'state',
  },
  { id: 'actions', header: 'Actions', cell: formatActionsStatus },
  {
    id: 'lastStateUpdate',
    header: 'Last state update (UTC)',
    cell: (alarm) => formatUtcDateTime(alarm.stateUpdatedTimestamp),
    sortingField: 'stateUpdatedTimestamp',
    width: STATE_UPDATE_COLUMN_WIDTH,
  },
  { id: 'conditions', header: 'Conditions', cell: formatConditions },
];

function matchesAlarm(alarm: AlarmSummary, filteringText: string): boolean {
  return alarm.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}

export function AlarmListPage() {
  const { data: alarms, error, isPending, isFetching, refetch } = useAlarms();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setActionsEnabled = useSetAlarmActionsEnabled();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const stateParam = searchParams.get(ALARM_STATE_SEARCH_PARAM);
  const stateFilter = isAlarmState(stateParam) ? stateParam : null;
  const alarmsInState = (alarms ?? []).filter(
    (alarm) => stateFilter === null || alarm.state === stateFilter,
  );

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(alarmsInState, {
      filtering: {
        filteringFunction: matchesAlarm,
        empty: (
          <EmptyState
            title="No alarms"
            description={
              stateFilter
                ? `No alarms are in the ${ALARM_STATE_DISPLAY[stateFilter].label} state.`
                : 'You have not created any alarms.'
            }
            action={
              <Button onClick={() => navigate(cloudwatchPaths.createAlarm)}>Create alarm</Button>
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No alarms match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {},
      selection: { trackBy: 'name' },
    });

  const selectedAlarms = collectionProps.selectedItems ?? [];
  const hasSelection = selectedAlarms.length > 0;

  function changeActionsEnabled(enabled: boolean): void {
    const names = selectedAlarms.map((alarm) => alarm.name);
    setActionsEnabled.mutate(
      { names, enabled },
      {
        onSuccess: ({ succeededNames, failures }) => {
          if (succeededNames.length > 0) {
            notify({
              type: 'success',
              content: `Actions ${enabled ? 'enabled' : 'disabled'} for ${succeededNames.join(', ')}.`,
            });
          }
          for (const failure of failures) {
            reportError(failure.error, `Failed to change the actions of ${failure.name}`);
          }
        },
      },
    );
  }

  function changeQuickFilter(value: string | undefined): void {
    const next = new URLSearchParams(searchParams);
    if (value && isAlarmState(value)) {
      next.set(ALARM_STATE_SEARCH_PARAM, value);
    } else {
      next.delete(ALARM_STATE_SEARCH_PARAM);
    }
    setSearchParams(next);
  }

  const selectedQuickFilter = stateFilter
    ? (QUICK_FILTER_OPTIONS.find((option) => option.value === stateFilter) ?? null)
    : null;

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
        columnDefinitions={COLUMNS}
        variant="full-page"
        stickyHeader
        resizableColumns
        selectionType="multi"
        trackBy="name"
        loading={isPending}
        loadingText="Loading alarms"
        ariaLabels={{
          selectionGroupLabel: 'Alarm selection',
          allItemsSelectionLabel: () =>
            hasSelection ? `${selectedAlarms.length} alarms selected` : 'No alarms selected',
          itemSelectionLabel: ({ selectedItems }, alarm) =>
            selectedItems.includes(alarm)
              ? `${alarm.name} is selected`
              : `${alarm.name} is not selected`,
          tableLabel: 'Alarms list view table',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={`(${alarmsInState.length})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!hasSelection}
                  disabledReason={NO_SELECTION_REASON}
                  onClick={() => actions.setSelectedItems([])}
                >
                  Clear selection
                </Button>
                <ButtonDropdown
                  disabled={!hasSelection}
                  disabledReason={NO_SELECTION_REASON}
                  items={[
                    { id: DELETE_ACTION, text: 'Delete' },
                    { id: ENABLE_ACTIONS, text: 'Enable actions' },
                    { id: DISABLE_ACTIONS, text: 'Disable actions' },
                  ]}
                  onItemClick={({ detail }) => {
                    if (detail.id === DELETE_ACTION) setIsDeleteModalOpen(true);
                    if (detail.id === ENABLE_ACTIONS) changeActionsEnabled(true);
                    if (detail.id === DISABLE_ACTIONS) changeActionsEnabled(false);
                  }}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(cloudwatchPaths.createAlarm)}>
                  Create alarm
                </Button>
              </SpaceBetween>
            }
          >
            Alarms
          </Header>
        }
        filter={
          <div className="lc-logs-filter-row">
            <div className="lc-logs-filter-input">
              <TextFilter
                {...filterProps}
                filteringPlaceholder="Filter alarms"
                filteringAriaLabel="Filter alarms"
                countText={`${filteredItemsCount ?? 0} matches`}
              />
            </div>
            <Select
              selectedOption={selectedQuickFilter}
              placeholder="Quick filters"
              ariaLabel="Quick filters for alarms"
              options={QUICK_FILTER_OPTIONS}
              onChange={({ detail }) => changeQuickFilter(detail.selectedOption.value)}
            />
          </div>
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
      {isDeleteModalOpen && hasSelection && (
        <DeleteAlarmsModal
          alarmNames={selectedAlarms.map((alarm) => alarm.name)}
          onDeleted={() => actions.setSelectedItems([])}
          onDismiss={() => setIsDeleteModalOpen(false)}
        />
      )}
    </SpaceBetween>
  );
}
