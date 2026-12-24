import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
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
  alarmTypeLabel,
  formatActionsStatus,
  formatConditions,
  isAlarmState,
} from './alarm-format';
import { ALARM_LIST_TAB_SEARCH_PARAM, alarmPaths, MUTE_RULES_TAB } from './alarm-paths';
import { useAlarms, useMutedAlarms, useSetAlarmActionsEnabled } from './alarms-queries';
import type { AlarmSummary } from './alarms-types';
import { DeleteAlarmsModal } from './DeleteAlarmsModal';
import { MuteRulesTab } from './mute-rules/MuteRulesTab';
import { matchCountText } from '../../../utils/match-count';

import '../logs/logs.css';

const RESOURCE_LABEL = 'alarms';
const DELETE_ACTION = 'delete';
const ENABLE_ACTIONS = 'enable-actions';
const DISABLE_ACTIONS = 'disable-actions';
const ALL_ALARMS_OPTION = 'all';
const NO_SELECTION_REASON = 'This action requires an alarm selection.';
/**
 * Pixels per column, so the table fits the content area at 1440 px with the side navigation
 * open; cells wrap their text, and Conditions takes the rest.
 */
const COLUMN_WIDTHS = {
  name: 200,
  type: 125,
  state: 145,
  actions: 105,
  muted: 110,
  lastStateUpdate: 170,
} as const;

const QUICK_FILTER_OPTIONS: SelectProps.Option[] = [
  { value: ALL_ALARMS_OPTION, label: 'All alarms' },
  ...ALARM_STATES.map((state) => ({ value: state, label: ALARM_STATE_DISPLAY[state].label })),
];

const ALARMS_TAB = 'alarms';

/** The alarm names in the open dialog, kept apart from the selection the refresh replaces. */
type OpenModal = { kind: 'delete'; names: string[] } | null;

function createColumns(
  mutedBy: ReadonlyMap<string, string[]>,
): TableProps.ColumnDefinition<AlarmSummary>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      cell: (alarm) => (
        <RouterLink href={cloudwatchPaths.alarm(alarm.name)}>{alarm.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
      width: COLUMN_WIDTHS.name,
    },
    {
      id: 'type',
      header: 'Type',
      cell: (alarm) => alarmTypeLabel(alarm.type),
      width: COLUMN_WIDTHS.type,
    },
    {
      id: 'state',
      header: 'State',
      cell: (alarm) => {
        const display = alarmStateDisplay(alarm.state);
        return <StatusIndicator type={display.statusType}>{display.label}</StatusIndicator>;
      },
      sortingField: 'state',
      width: COLUMN_WIDTHS.state,
    },
    { id: 'actions', header: 'Actions', cell: formatActionsStatus, width: COLUMN_WIDTHS.actions },
    {
      id: 'muted',
      header: 'Actions muted',
      cell: (alarm) => {
        const ruleNames = mutedBy.get(alarm.name);
        return ruleNames ? `Muted by ${ruleNames.join(', ')}` : '-';
      },
      width: COLUMN_WIDTHS.muted,
    },
    {
      id: 'lastStateUpdate',
      header: 'Last state update (UTC)',
      cell: (alarm) => formatUtcDateTime(alarm.stateUpdatedTimestamp),
      sortingField: 'stateUpdatedTimestamp',
      width: COLUMN_WIDTHS.lastStateUpdate,
    },
    { id: 'conditions', header: 'Conditions', cell: formatConditions },
  ];
}

/** A composite alarm's rule keeps the alarms it names from being deleted before it. */
function compositesFirst(alarms: readonly AlarmSummary[]): string[] {
  const isComposite = (alarm: AlarmSummary) => alarm.type === 'CompositeAlarm';
  return [...alarms.filter(isComposite), ...alarms.filter((alarm) => !isComposite(alarm))].map(
    (alarm) => alarm.name,
  );
}

function matchesAlarm(alarm: AlarmSummary, filteringText: string): boolean {
  return alarm.name.toLowerCase().includes(filteringText.trim().toLowerCase());
}

function AlarmsTable() {
  const { data: alarms, error, isPending, isFetching, refetch } = useAlarms();
  const mutedAlarms = useMutedAlarms();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setActionsEnabled = useSetAlarmActionsEnabled();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const mutedBy = new Map(
    (mutedAlarms.data ?? []).map((entry) => [entry.alarmName, entry.muteRuleNames]),
  );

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
        columnDefinitions={createColumns(mutedBy)}
        variant="full-page"
        stickyHeader
        resizableColumns
        wrapLines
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
                <Button
                  onClick={() =>
                    navigate(
                      alarmPaths.createCompositeAlarmFrom(
                        selectedAlarms.map((alarm) => alarm.name),
                      ),
                    )
                  }
                >
                  Create composite alarm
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
                    if (detail.id === DELETE_ACTION) {
                      setOpenModal({ kind: 'delete', names: compositesFirst(selectedAlarms) });
                    }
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
                countText={matchCountText(filteredItemsCount)}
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
      {openModal?.kind === 'delete' && (
        <DeleteAlarmsModal
          alarmNames={openModal.names}
          onDeleted={() => actions.setSelectedItems([])}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </SpaceBetween>
  );
}

/** The alarm list (capture 01) with a Mute rules tab (built without a capture). */
export function AlarmListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab =
    searchParams.get(ALARM_LIST_TAB_SEARCH_PARAM) === MUTE_RULES_TAB ? MUTE_RULES_TAB : ALARMS_TAB;

  function changeTab(tabId: string): void {
    const next = new URLSearchParams(searchParams);
    if (tabId === MUTE_RULES_TAB) {
      next.set(ALARM_LIST_TAB_SEARCH_PARAM, MUTE_RULES_TAB);
    } else {
      next.delete(ALARM_LIST_TAB_SEARCH_PARAM);
    }
    setSearchParams(next);
  }

  return (
    <Tabs
      activeTabId={activeTab}
      ariaLabel="Alarms and mute rules"
      onChange={({ detail }) => changeTab(detail.activeTabId)}
      tabs={[
        { id: ALARMS_TAB, label: 'Alarms', content: <AlarmsTable /> },
        { id: MUTE_RULES_TAB, label: 'Mute rules', content: <MuteRulesTab /> },
      ]}
    />
  );
}
