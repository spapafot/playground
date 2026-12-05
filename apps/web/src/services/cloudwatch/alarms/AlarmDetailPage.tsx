import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingState } from '../../../components/LoadingState';
import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { cloudwatchPaths } from '../cloudwatch-paths';
import { MetricGraphPanel } from '../metrics/MetricGraphPanel';
import { formatPeriod, formatUtcDateTime } from '../metrics/metrics-format';
import {
  ALARM_STATE_DISPLAY,
  alarmStateDisplay,
  formatActionsStatus,
  formatConditions,
  treatMissingDataLabel,
} from './alarm-format';
import { useAlarm, useAlarmHistory, useSetAlarmActionsEnabled } from './alarms-queries';
import type { AlarmState, AlarmSummary } from './alarms-types';
import { DeleteAlarmsModal } from './DeleteAlarmsModal';

const DEFAULT_RANGE: MetricTimeRangeId = '3h';
const ENABLE_ACTIONS = 'enable-actions';
const DISABLE_ACTIONS = 'disable-actions';
const HISTORY_TYPE_LABELS: Readonly<Record<string, string>> = {
  ConfigurationUpdate: 'Configuration update',
  StateUpdate: 'State update',
  Action: 'Action',
};

interface AlarmAction {
  state: AlarmState;
  arn: string;
}

function listActions(alarm: AlarmSummary): AlarmAction[] {
  return [
    ...alarm.alarmActions.map((arn) => ({ state: 'ALARM' as const, arn })),
    ...alarm.okActions.map((arn) => ({ state: 'OK' as const, arn })),
    ...alarm.insufficientDataActions.map((arn) => ({ state: 'INSUFFICIENT_DATA' as const, arn })),
  ];
}

/** SNS topic ARNs are notifications; anything else is shown by its ARN service. */
function actionType(arn: string): string {
  const service = arn.split(':')[2];
  if (service === 'sns') return 'Notification';
  if (service === 'lambda') return 'Lambda action';
  return service ?? '-';
}

function HistoryTab({ alarmName }: { alarmName: string }) {
  const history = useAlarmHistory(alarmName);
  return (
    <Table
      items={history.data ?? []}
      loading={history.isPending}
      loadingText="Loading history"
      variant="embedded"
      header={
        <Header
          counter={history.data ? `(${history.data.length})` : undefined}
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh history"
              loading={history.isFetching && !history.isPending}
              onClick={() => void history.refetch()}
            />
          }
        >
          History
        </Header>
      }
      ariaLabels={{ tableLabel: 'Alarm history' }}
      empty={
        history.error ? (
          <ResourceErrorAlert
            error={history.error}
            resourceLabel="alarm history"
            onRetry={() => void history.refetch()}
          />
        ) : (
          <EmptyState title="No history" description="This alarm has no history yet." />
        )
      }
      columnDefinitions={[
        {
          id: 'date',
          header: 'Date (UTC)',
          cell: (item) => formatUtcDateTime(item.timestamp),
          isRowHeader: true,
        },
        { id: 'type', header: 'Type', cell: (item) => HISTORY_TYPE_LABELS[item.type] ?? item.type },
        { id: 'description', header: 'Description', cell: (item) => item.summary },
      ]}
    />
  );
}

function ActionsTab({ alarm }: { alarm: AlarmSummary }) {
  const actions = listActions(alarm);
  return (
    <Table
      items={actions}
      variant="embedded"
      header={
        <Header counter={`(${actions.length})`} description={formatActionsStatus(alarm)}>
          Actions
        </Header>
      }
      ariaLabels={{ tableLabel: 'Alarm actions' }}
      empty={<EmptyState title="No actions" description="This alarm notifies no one." />}
      columnDefinitions={[
        {
          id: 'state',
          header: 'Alarm state trigger',
          cell: (action) => ALARM_STATE_DISPLAY[action.state].triggerLabel,
          isRowHeader: true,
        },
        { id: 'type', header: 'Type', cell: (action) => actionType(action.arn) },
        { id: 'arn', header: 'Target', cell: (action) => action.arn },
      ]}
    />
  );
}

function AlarmDetails({ alarm }: { alarm: AlarmSummary }) {
  const state = alarmStateDisplay(alarm.state);
  const dimensions = alarm.dimensions.map((dimension) => `${dimension.name} = ${dimension.value}`);
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: alarm.name },
          { label: 'Type', value: 'Metric alarm' },
          { label: 'Description', value: alarm.description ?? '-' },
          {
            label: 'State',
            value: <StatusIndicator type={state.statusType}>{state.label}</StatusIndicator>,
          },
          { label: 'Threshold', value: formatConditions(alarm) },
          {
            label: 'Last state update (UTC)',
            value: formatUtcDateTime(alarm.stateUpdatedTimestamp),
          },
          { label: 'State reason', value: alarm.stateReason ?? '-' },
          { label: 'Actions', value: formatActionsStatus(alarm) },
          { label: 'Namespace', value: alarm.namespace ?? '-' },
          { label: 'Metric name', value: alarm.metricName ?? '-' },
          { label: 'Dimensions', value: dimensions.length > 0 ? dimensions.join(', ') : '-' },
          { label: 'Statistic', value: alarm.statistic ?? '-' },
          { label: 'Period', value: alarm.period === null ? '-' : formatPeriod(alarm.period) },
          {
            label: 'Datapoints to alarm',
            value: `${alarm.datapointsToAlarm ?? alarm.evaluationPeriods} out of ${alarm.evaluationPeriods}`,
          },
          { label: 'Missing data treatment', value: treatMissingDataLabel(alarm.treatMissingData) },
          { label: 'ARN', value: <CopyableValue label="ARN" value={alarm.arn} /> },
        ]}
      />
    </Container>
  );
}

/** One alarm (built without a capture): graph with the threshold, details, actions, history. */
export function AlarmDetailPage() {
  const name = useParams().alarm ?? '';
  const navigate = useNavigate();
  const alarmQuery = useAlarm(name);
  const setActionsEnabled = useSetAlarmActionsEnabled();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  if (alarmQuery.isPending) {
    return <LoadingState text="Loading alarm" />;
  }
  if (alarmQuery.error) {
    return isNotFound(alarmQuery.error) ? (
      <NotFoundState
        title="Alarm not found"
        message={`The alarm ${name} does not exist.`}
        backHref={cloudwatchPaths.alarms}
        backText="View all alarms"
      />
    ) : (
      <ResourceErrorAlert
        error={alarmQuery.error}
        resourceLabel="alarm"
        onRetry={() => void alarmQuery.refetch()}
      />
    );
  }

  const alarm = alarmQuery.data;
  const graphedMetric =
    alarm.namespace && alarm.metricName && alarm.statistic && alarm.period
      ? {
          namespace: alarm.namespace,
          metricName: alarm.metricName,
          dimensions: alarm.dimensions,
          stat: alarm.statistic,
          period: alarm.period,
        }
      : null;

  function changeActionsEnabled(enabled: boolean): void {
    setActionsEnabled.mutate(
      { names: [alarm.name], enabled },
      {
        onSuccess: ({ failures }) => {
          for (const failure of failures) {
            reportError(failure.error, `Failed to change the actions of ${failure.name}`);
          }
          if (failures.length === 0) {
            notify({
              type: 'success',
              content: `Actions ${enabled ? 'enabled' : 'disabled'} for ${alarm.name}.`,
            });
          }
        },
      },
    );
  }

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button onClick={() => setIsDeleteModalOpen(true)}>Delete</Button>
            <ButtonDropdown
              items={[
                { id: ENABLE_ACTIONS, text: 'Enable actions', disabled: alarm.actionsEnabled },
                { id: DISABLE_ACTIONS, text: 'Disable actions', disabled: !alarm.actionsEnabled },
              ]}
              onItemClick={({ detail }) => changeActionsEnabled(detail.id === ENABLE_ACTIONS)}
            >
              Actions
            </ButtonDropdown>
          </SpaceBetween>
        }
      >
        {alarm.name}
      </Header>
      {graphedMetric ? (
        <MetricGraphPanel
          metrics={[graphedMetric]}
          range={range}
          onRangeChange={setRange}
          ariaLabel="Alarm graph"
          description={formatConditions(alarm)}
          thresholds={
            alarm.threshold === null
              ? []
              : [{ label: `Threshold ${alarm.threshold}`, value: alarm.threshold }]
          }
        />
      ) : (
        <Container>
          <Box color="text-body-secondary">
            This alarm watches a metric math expression, which Playground does not graph.
          </Box>
        </Container>
      )}
      <AlarmDetails alarm={alarm} />
      <Tabs
        tabs={[
          { id: 'actions', label: 'Actions', content: <ActionsTab alarm={alarm} /> },
          { id: 'history', label: 'History', content: <HistoryTab alarmName={alarm.name} /> },
        ]}
      />
      {isDeleteModalOpen && (
        <DeleteAlarmsModal
          alarmNames={[alarm.name]}
          onDeleted={(deletedNames) => {
            if (deletedNames.length > 0) navigate(cloudwatchPaths.alarms);
          }}
          onDismiss={() => setIsDeleteModalOpen(false)}
        />
      )}
    </SpaceBetween>
  );
}
