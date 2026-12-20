import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useState } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { MetricChart } from '../../../../components/MetricChart';
import { MetricTimeRangeControl } from '../../../../components/MetricTimeRangeControl';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../../components/metric-time-range';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../../components/RouterLink';
import { alarmStateDisplay, formatConditions } from '../../../cloudwatch/alarms/alarm-format';
import { useAlarms } from '../../../cloudwatch/alarms/alarms-queries';
import { cloudwatchPaths } from '../../../cloudwatch/cloudwatch-paths';
import type { TableDetail } from '../../dynamodb-types';
import { isTableAlarm } from '../table-detail/TableAlarmsStatus';
import { buildTableMetricWidgets, useTableMetrics } from './table-metrics';

const DEFAULT_RANGE: MetricTimeRangeId = '1h';
const WIDGETS_PER_ROW = 3;

function TableAlarmsContainer({ table }: { table: TableDetail }) {
  const followLink = useFollowLink();
  const alarms = useAlarms();
  const tableAlarms = (alarms.data ?? []).filter((alarm) => isTableAlarm(alarm, table.name));

  return (
    <Table
      variant="container"
      items={tableAlarms}
      trackBy="name"
      loading={alarms.isPending}
      loadingText="Loading alarms"
      header={
        <Header
          variant="h2"
          counter={`(${tableAlarms.length})`}
          info={<InfoLink topic="CloudWatch alarms" />}
          description="CloudWatch alarms on the metrics of this table."
          actions={
            <Button href={cloudwatchPaths.createAlarm} onFollow={followLink}>
              Create alarm
            </Button>
          }
        >
          CloudWatch alarms
        </Header>
      }
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: (alarm) => (
            <RouterLink href={cloudwatchPaths.alarm(alarm.name)}>{alarm.name}</RouterLink>
          ),
          isRowHeader: true,
        },
        {
          id: 'state',
          header: 'State',
          cell: (alarm) => {
            const display = alarmStateDisplay(alarm.state);
            return <StatusIndicator type={display.statusType}>{display.label}</StatusIndicator>;
          },
        },
        { id: 'metric', header: 'Metric name', cell: (alarm) => alarm.metricName },
        { id: 'conditions', header: 'Conditions', cell: (alarm) => formatConditions(alarm) },
      ]}
      empty={
        alarms.error ? (
          <ResourceErrorAlert
            error={alarms.error}
            resourceLabel="alarms"
            onRetry={() => void alarms.refetch()}
          />
        ) : (
          <Box textAlign="center" color="inherit">
            <b>No alarms</b>
            <Box variant="p" color="inherit">
              No CloudWatch alarms watch this table.
            </Box>
          </Box>
        )
      }
    />
  );
}

/**
 * Built without a capture: the table's CloudWatch graphs and alarms. The emulator publishes no
 * throttling metrics, so those graphs are left out.
 */
export function MonitorTab({ table }: { table: TableDetail }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useTableMetrics(table, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);
  const widgets = data?.widgets ?? buildTableMetricWidgets(table, timeWindow.period);

  return (
    <SpaceBetween size="l">
      <TableAlarmsContainer table={table} />
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="CloudWatch metrics" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs" alignItems="center">
                <MetricTimeRangeControl value={range} onChange={setRange} />
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh metrics"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
              </SpaceBetween>
            }
          >
            CloudWatch metrics
          </Header>
        }
      >
        {error ? (
          <ResourceErrorAlert
            error={error}
            resourceLabel="metrics"
            onRetry={() => void refetch()}
          />
        ) : (
          <ColumnLayout columns={WIDGETS_PER_ROW}>
            {widgets.map((widget) => (
              <section key={widget.id} aria-label={widget.title}>
                <Header variant="h3">{widget.title}</Header>
                <MetricChart
                  series={(data?.series ?? []).filter((series) =>
                    widget.queries.some((query) => query.id === series.id),
                  )}
                  startTime={timeWindow.startTime}
                  endTime={timeWindow.endTime}
                  status={isPending ? 'loading' : 'finished'}
                  ariaLabel={`${widget.title} graph`}
                  unit={widget.unit}
                />
              </section>
            ))}
          </ColumnLayout>
        )}
      </Container>
    </SpaceBetween>
  );
}
