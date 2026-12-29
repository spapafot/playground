import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useCollection } from '@cloudscape-design/collection-hooks';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { useSplitPanel } from '../../../shell/split-panel';
import { matchCountText } from '../../../utils/match-count';
import type { AlarmSummary } from '../../cloudwatch/alarms/alarms-types';
import { useAlarms } from '../../cloudwatch/alarms/alarms-queries';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import {
  useHealthCheckSources,
  useHealthStatuses,
  usePolledHealthChecks,
} from '../health-checks-queries';
import { route53Paths } from '../route53-paths';
import type { HealthCheck, HealthStatus } from '../route53-types';
import { alarmsOf } from './health-check-alarms';
import { healthCheckDetails, healthCheckName, resourceLabel } from './health-check-format';
import { HealthCheckMetrics } from './HealthCheckMetrics';
import { type HealthCheckAction, HealthCheckActionModal } from './HealthCheckModals';
import { CurrentStatus, StateIndicator, StatusHistory } from './HealthStatus';

const TITLE = 'Health checks';

interface HealthCheckRow {
  id: string;
  check: HealthCheck;
  status: HealthStatus | undefined;
  alarms: AlarmSummary[];
  // The columns as text, for the filter and the sorting
  name: string;
  stateText: string;
  resource: string;
  source: string;
  details: string;
}

const ID_COLUMN: TableProps.ColumnDefinition<HealthCheckRow> = {
  id: 'id',
  header: 'ID',
  cell: ({ id }) => <RouterLink href={route53Paths.healthCheck(id)}>{id}</RouterLink>,
  sortingField: 'id',
  isRowHeader: true,
};
const DATA_COLUMNS: TableProps.ColumnDefinition<HealthCheckRow>[] = [
  ID_COLUMN,
  { id: 'name', header: 'Name', cell: ({ name }) => name || EMPTY_VALUE, sortingField: 'name' },
  {
    id: 'state',
    header: 'State',
    cell: ({ check }) => <StateIndicator isDisabled={check.isDisabled} />,
    sortingField: 'stateText',
  },
  { id: 'resource', header: 'Resource', cell: (row) => row.resource, sortingField: 'resource' },
  {
    id: 'source',
    header: 'Health check source',
    cell: ({ source }) => source || EMPTY_VALUE,
    sortingField: 'source',
  },
  {
    id: 'details',
    header: 'Details',
    cell: ({ details }) => details || EMPTY_VALUE,
    sortingField: 'details',
  },
  {
    id: 'history',
    header: 'Status in last 24 hours',
    cell: ({ status }) => <StatusHistory status={status} />,
  },
  {
    id: 'current',
    header: 'Current status',
    cell: ({ status }) => <CurrentStatus status={status} />,
  },
  {
    id: 'alarm',
    header: 'Alarm',
    cell: ({ id, alarms }) =>
      alarms.length > 0 ? (
        <RouterLink href={route53Paths.healthCheck(id, 'alarms')}>
          {alarms.length === 1 ? '1 alarm' : `${alarms.length} alarms`}
        </RouterLink>
      ) : (
        <>
          None, <RouterLink href={cloudwatchPaths.createAlarm}>Create alarm</RouterLink>
        </>
      ),
  },
];

type RowAction = HealthCheckAction | 'edit';

function toActionItems({ isInverted, isDisabled }: HealthCheck) {
  return [
    { id: 'edit' satisfies RowAction, text: 'Edit' },
    { id: 'invert' satisfies RowAction, text: isInverted ? 'Stop inverting' : 'Invert' },
    { id: 'disable' satisfies RowAction, text: isDisabled ? 'Enable' : 'Disable' },
    { id: 'delete' satisfies RowAction, text: 'Delete' },
  ];
}

function useRows(checks: readonly HealthCheck[] | undefined): HealthCheckRow[] {
  const { data: statuses } = useHealthStatuses();
  const { data: alarms } = useAlarms();
  const { data: sources } = useHealthCheckSources();
  return useMemo(() => {
    const statusById = new Map(statuses?.map((status) => [status.healthCheckId, status]));
    const sourceById = new Map(sources?.map((source) => [source.id, source]));
    return (checks ?? []).map((check) => ({
      id: check.id,
      check,
      status: statusById.get(check.id),
      alarms: alarmsOf(alarms, check.id),
      name: check.name ?? '',
      stateText: check.isDisabled ? 'Disabled' : 'Enabled',
      resource: resourceLabel(check),
      source:
        sourceById.get(check.healthCheckSourceId ?? '')?.name ?? check.healthCheckSourceId ?? '',
      details: healthCheckDetails(check),
    }));
  }, [checks, statuses, alarms, sources]);
}

export function HealthChecksTable() {
  const navigate = useNavigate();
  const { data: checks, error, isPending, isFetching, refetch } = usePolledHealthChecks();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // The refreshed list drops a deleted health check before its dialog closes
  const [dialog, setDialog] = useState<{
    action: HealthCheckAction;
    healthCheck: HealthCheck;
  } | null>(null);
  const rows = useRows(checks);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows, {
      filtering: {
        filteringFunction: (row, text) =>
          [row.id, row.name, row.stateText, row.resource, row.source, row.details]
            .join('\n')
            .toLowerCase()
            .includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No health checks"
            description="There are no health checks created for this account."
            action={
              <Button onClick={() => navigate(route53Paths.createHealthCheck)}>
                Create health check
              </Button>
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No health check matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: { defaultState: { sortingColumn: ID_COLUMN } },
      pagination: { pageSize },
      selection: { trackBy: 'id' },
    });
  const selected = collectionProps.selectedItems ?? [];
  const [firstSelected] = selected;
  const isSingle = selected.length === 1;

  const splitPanel = useSplitPanel({
    header:
      selected.length === 0
        ? 'Select a health check'
        : `${selected.length} health ${isSingle ? 'check' : 'checks'} selected`,
    content: firstSelected ? (
      <SpaceBetween size="l">
        {selected.map(({ id, check }) => (
          <HealthCheckMetrics
            key={id}
            healthCheckId={id}
            title={isSingle ? 'Metrics' : `Metrics of ${healthCheckName(check)}`}
          />
        ))}
      </SpaceBetween>
    ) : (
      <Box color="text-status-inactive">Select a health check to see its metrics.</Box>
    ),
    hidesPreferences: true,
  });

  function runAction(action: RowAction, healthCheck: HealthCheck): void {
    if (action === 'edit') navigate(route53Paths.editHealthCheck(healthCheck.id));
    else setDialog({ action, healthCheck });
  }

  const actionsColumn: TableProps.ColumnDefinition<HealthCheckRow> = {
    id: 'actions',
    header: 'Actions',
    cell: ({ check }) => (
      <ButtonDropdown
        variant="inline-icon"
        ariaLabel={`Actions for ${healthCheckName(check)}`}
        expandToViewport
        items={toActionItems(check)}
        onItemClick={({ detail }) => runAction(detail.id as RowAction, check)}
      />
    ),
    minWidth: 100,
  };

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="health checks"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        onSelectionChange={(event) => {
          collectionProps.onSelectionChange?.(event);
          splitPanel.setOpen(true);
        }}
        items={items}
        columnDefinitions={[...DATA_COLUMNS, actionsColumn]}
        variant="borderless"
        stickyColumns={{ last: 1 }}
        selectionType="multi"
        loading={isPending}
        loadingText="Loading health checks"
        ariaLabels={{
          tableLabel: TITLE,
          selectionGroupLabel: 'Health check selection',
          allItemsSelectionLabel: () => 'Select all health checks',
          itemSelectionLabel: (_selection, { check }) => `Select ${healthCheckName(check)}`,
        }}
        header={
          <Header
            variant="h1"
            counter={`(${checks?.length ?? 0})`}
            info={<InfoLink topic={TITLE} />}
            description="Route 53 health checks monitor the health and performance of your application's servers and endpoints."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh health checks"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button variant="primary" onClick={() => navigate(route53Paths.createHealthCheck)}>
                  Create health check
                </Button>
              </SpaceBetween>
            }
          >
            {TITLE}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter health checks"
            filteringAriaLabel="Filter health checks"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="health checks"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {dialog && (
        <HealthCheckActionModal
          action={dialog.action}
          healthCheck={dialog.healthCheck}
          onDismiss={() => setDialog(null)}
        />
      )}
    </SpaceBetween>
  );
}
