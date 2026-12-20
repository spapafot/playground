import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { cloudwatchPaths } from '../cloudwatch-paths';
import { MetricGraphPanel } from '../metrics/MetricGraphPanel';
import { formatPeriod, formatUtcDateTime } from '../metrics/metrics-format';
import { relativeRange, type GraphTimeRange } from '../time-range/graph-time-range';
import { AlarmActionsTable } from './actions/AlarmActionsTable';
import {
  alarmStateDisplay,
  alarmTypeLabel,
  formatActionsStatus,
  formatConditions,
  formatEvaluationWindow,
  formatWarmUp,
  treatMissingDataLabel,
} from './alarm-format';
import { alarmPaths } from './alarm-paths';
import { ChildAlarmsTab, ContributorsTab, HistoryTab, ParentAlarmsTab, TagsTab } from './AlarmTabs';
import { useAlarm, useMutedAlarms, useSetAlarmActionsEnabled } from './alarms-queries';
import type { AlarmSummary } from './alarms-types';
import { DeleteAlarmsModal } from './DeleteAlarmsModal';
import { mathGraphQueries } from './create-alarm/alarm-evaluation-model';
import { alarmQueryGraph, isGroupedQuery } from './create-alarm/alarm-query-model';
import { formatQueryTimeRange, formatSchedule, roleNameOf } from './log-alarms/log-alarm-format';

const DEFAULT_RANGE = relativeRange('3h');
const IN_WARM_UP = 'IN_WARM_UP';
const ENABLE_ACTIONS = 'enable-actions';
const DISABLE_ACTIONS = 'disable-actions';
const SUPPRESSED_BY_LABELS: Readonly<Record<string, string>> = {
  Alarm: 'Suppressed while the suppressor alarm is in alarm',
  WaitPeriod: 'Suppressed during the wait period',
  ExtensionPeriod: 'Suppressed during the extension period',
};

function MutedByValue({ alarmName }: { alarmName: string }) {
  const muted = useMutedAlarms();
  const ruleNames = muted.data?.find((entry) => entry.alarmName === alarmName)?.muteRuleNames;
  if (!ruleNames?.length) return <>-</>;
  return (
    <SpaceBetween direction="horizontal" size="xs">
      <span>Muted by</span>
      {ruleNames.map((ruleName) => (
        <RouterLink key={ruleName} href={alarmPaths.muteRule(ruleName)}>
          {ruleName}
        </RouterLink>
      ))}
    </SpaceBetween>
  );
}

function formatDimensions(dimensions: AlarmSummary['dimensions']): string {
  const pairs = dimensions.map((dimension) => `${dimension.name} = ${dimension.value}`);
  return pairs.length > 0 ? pairs.join(', ') : '-';
}

/** The expression and every metric it uses, for a metric math alarm. */
function mathDetails(alarm: AlarmSummary) {
  const { math } = alarm;
  if (!math) return [];
  return [
    { label: 'Math expression', value: <Box variant="code">{math.expression}</Box> },
    { label: 'Expression label', value: math.label ?? '-' },
    {
      label: 'Metrics of the expression',
      value: (
        <SpaceBetween size="xxs">
          {math.metrics.map((metric) => (
            <span key={metric.id}>
              {`${metric.id}: ${metric.namespace} ${metric.metricName} (${metric.statistic})`}
              {metric.dimensions.length > 0 ? `, ${formatDimensions(metric.dimensions)}` : ''}
            </span>
          ))}
        </SpaceBetween>
      ),
    },
  ];
}

/** The query of an alarm on a Metrics Insights query. */
function queryDetails(query: NonNullable<AlarmSummary['insightsQuery']>) {
  return [
    { label: 'Metrics Insights query', value: <Box variant="code">{query.query}</Box> },
    { label: 'Label', value: query.label ?? '-' },
    {
      label: 'Series',
      value: isGroupedQuery(query.query)
        ? 'One per group: the alarm is in alarm while any group is'
        : 'One',
    },
  ];
}

function metricDetails(alarm: AlarmSummary) {
  const isAnomaly = typeof alarm.anomalyBandWidth === 'number';
  return [
    { label: 'Threshold type', value: isAnomaly ? 'Anomaly detection' : 'Static' },
    { label: 'Threshold', value: formatConditions(alarm) },
    ...(alarm.insightsQuery
      ? queryDetails(alarm.insightsQuery)
      : alarm.math
        ? mathDetails(alarm)
        : [
            { label: 'Namespace', value: alarm.namespace ?? '-' },
            { label: 'Metric name', value: alarm.metricName ?? '-' },
            { label: 'Dimensions', value: formatDimensions(alarm.dimensions) },
            { label: 'Statistic', value: alarm.statistic ?? '-' },
          ]),
    { label: 'Period', value: alarm.period === null ? '-' : formatPeriod(alarm.period) },
    {
      label: 'Datapoints to alarm',
      value: `${alarm.datapointsToAlarm ?? alarm.evaluationPeriods} out of ${alarm.evaluationPeriods}`,
    },
    { label: 'Missing data treatment', value: treatMissingDataLabel(alarm.treatMissingData) },
    { label: 'Evaluation window', value: formatEvaluationWindow(alarm.wallClockWindow) },
    { label: 'Warm-up period', value: formatWarmUp(alarm.warmUp) },
  ];
}

function logDetails(alarm: AlarmSummary) {
  const query = alarm.logQuery;
  return [
    { label: 'Conditions', value: formatConditions(alarm) },
    {
      label: 'Log groups',
      value: query?.logGroupNames.length ? (
        <SpaceBetween direction="horizontal" size="xs">
          {query.logGroupNames.map((logGroupName) => (
            <RouterLink key={logGroupName} href={cloudwatchPaths.logGroup(logGroupName)}>
              {logGroupName}
            </RouterLink>
          ))}
        </SpaceBetween>
      ) : (
        '-'
      ),
    },
    { label: 'Aggregation', value: query?.aggregationExpression || '-' },
    { label: 'Schedule', value: formatSchedule(query?.scheduleExpression ?? '') },
    {
      label: 'Query time range',
      value: query ? formatQueryTimeRange(query.startTimeOffset, query.endTimeOffset) : '-',
    },
    {
      label: 'Query results to alarm',
      value: `${alarm.datapointsToAlarm ?? alarm.evaluationPeriods} out of ${alarm.evaluationPeriods}`,
    },
    { label: 'Missing data treatment', value: treatMissingDataLabel(alarm.treatMissingData) },
    {
      label: 'Service role',
      value: query?.roleArn ? <CopyableValue label="Role ARN" value={query.roleArn} /> : '-',
    },
  ];
}

function typeDetails(alarm: AlarmSummary) {
  if (alarm.type === 'CompositeAlarm') return compositeDetails(alarm);
  return alarm.type === 'LogAlarm' ? logDetails(alarm) : metricDetails(alarm);
}

function compositeDetails(alarm: AlarmSummary) {
  const suppressor = alarm.actionsSuppressor;
  return [
    {
      label: 'Actions suppressor',
      value: suppressor ? (
        <RouterLink href={cloudwatchPaths.alarm(suppressor)}>{suppressor}</RouterLink>
      ) : (
        '-'
      ),
    },
    ...(suppressor
      ? [
          { label: 'Wait period', value: `${alarm.actionsSuppressorWaitPeriod ?? 0} seconds` },
          {
            label: 'Extension period',
            value: `${alarm.actionsSuppressorExtensionPeriod ?? 0} seconds`,
          },
          {
            label: 'Actions suppression',
            value: alarm.actionsSuppressedBy
              ? (SUPPRESSED_BY_LABELS[alarm.actionsSuppressedBy] ?? alarm.actionsSuppressedBy)
              : 'Not suppressed',
          },
        ]
      : []),
  ];
}

function AlarmDetails({ alarm }: { alarm: AlarmSummary }) {
  const state = alarmStateDisplay(alarm.state);
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Name', value: alarm.name },
          { label: 'Type', value: alarmTypeLabel(alarm.type) },
          { label: 'Description', value: alarm.description ?? '-' },
          {
            label: 'State',
            value: (
              <SpaceBetween size="xxs">
                <StatusIndicator type={state.statusType}>{state.label}</StatusIndicator>
                {alarm.evaluationState === IN_WARM_UP ? (
                  <Box variant="small">In warm-up: not evaluated yet</Box>
                ) : null}
              </SpaceBetween>
            ),
          },
          {
            label: 'Last state update (UTC)',
            value: formatUtcDateTime(alarm.stateUpdatedTimestamp),
          },
          { label: 'State reason', value: alarm.stateReason ?? '-' },
          { label: 'Actions', value: formatActionsStatus(alarm) },
          { label: 'Mute rules', value: <MutedByValue alarmName={alarm.name} /> },
          ...typeDetails(alarm),
          { label: 'ARN', value: <CopyableValue label="ARN" value={alarm.arn} /> },
        ]}
      />
    </Container>
  );
}

function LogAlarmQuery({ alarm }: { alarm: AlarmSummary }) {
  const roleArn = alarm.logQuery?.roleArn;
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={roleArn ? `Runs as the role ${roleNameOf(roleArn)}.` : undefined}
        >
          Query
        </Header>
      }
    >
      <Box variant="code">{alarm.logQuery?.queryString || '-'}</Box>
    </Container>
  );
}

function AlarmRule({ alarm }: { alarm: AlarmSummary }) {
  return (
    <Container header={<Header variant="h2">Alarm rule</Header>}>
      <Box variant="code">{alarm.alarmRule ?? '-'}</Box>
    </Container>
  );
}

/**
 * One alarm (built without a capture): a metric alarm's graph with the threshold or a composite
 * alarm's rule, details, and tabs for the actions, history and tags.
 */
export function AlarmDetailPage() {
  const name = useParams().alarm ?? '';
  const navigate = useNavigate();
  const alarmQuery = useAlarm(name);
  const setActionsEnabled = useSetAlarmActionsEnabled();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [range, setRange] = useState<GraphTimeRange>(DEFAULT_RANGE);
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
  const isComposite = alarm.type === 'CompositeAlarm';
  const isLogAlarm = alarm.type === 'LogAlarm';
  const insightsQuery = alarm.insightsQuery ?? null;
  const isGroupedQueryAlarm = insightsQuery !== null && isGroupedQuery(insightsQuery.query);
  const thresholds =
    alarm.threshold === null
      ? []
      : [{ label: `Threshold ${alarm.threshold}`, value: alarm.threshold }];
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
            <Button onClick={() => navigate(alarmPaths.editAlarm(alarm.name))}>Edit</Button>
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
      {isComposite ? (
        <AlarmRule alarm={alarm} />
      ) : isLogAlarm ? (
        <LogAlarmQuery alarm={alarm} />
      ) : insightsQuery && alarm.period ? (
        <MetricGraphPanel
          metrics={[]}
          queries={alarmQueryGraph(insightsQuery.query, insightsQuery.label ?? '', alarm.period)}
          range={range}
          onRangeChange={setRange}
          title={insightsQuery.label ?? 'Metrics Insights query'}
          ariaLabel="Alarm graph"
          description={formatConditions(alarm)}
          thresholds={thresholds}
        />
      ) : graphedMetric ? (
        <MetricGraphPanel
          metrics={[graphedMetric]}
          queries={alarm.math ? mathGraphQueries(alarm.math, graphedMetric.period) : undefined}
          range={range}
          onRangeChange={setRange}
          title={alarm.math ? alarm.math.label || alarm.math.expression : undefined}
          ariaLabel="Alarm graph"
          description={formatConditions(alarm)}
          thresholds={thresholds}
        />
      ) : (
        <Container>
          <Box color="text-body-secondary">
            This alarm watches metric math that Playground does not graph.
          </Box>
        </Container>
      )}
      <AlarmDetails alarm={alarm} />
      <Tabs
        tabs={[
          ...(isComposite
            ? [
                {
                  id: 'children',
                  label: 'Alarms in the rule',
                  content: <ChildAlarmsTab alarmName={alarm.name} />,
                },
              ]
            : []),
          ...(isGroupedQueryAlarm
            ? [
                {
                  id: 'contributors',
                  label: 'Contributors',
                  content: <ContributorsTab alarmName={alarm.name} />,
                },
              ]
            : []),
          {
            id: 'actions',
            label: 'Actions',
            content: <AlarmActionsTable actions={alarm} description={formatActionsStatus(alarm)} />,
          },
          { id: 'history', label: 'History', content: <HistoryTab alarmName={alarm.name} /> },
          {
            id: 'parents',
            label: 'Parent alarms',
            content: <ParentAlarmsTab alarmName={alarm.name} />,
          },
          { id: 'tags', label: 'Tags', content: <TagsTab alarmName={alarm.name} /> },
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
