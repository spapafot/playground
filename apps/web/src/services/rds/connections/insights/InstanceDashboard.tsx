import AreaChart from '@cloudscape-design/components/area-chart';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';

import { EMPTY_VALUE } from '../../../../config';
import { formatEngine } from '../../rds-format';
import type { DbInstance } from '../../rds-types';
import { useDbLoad, useTopDimensions } from '../connections-queries';
import type { InsightsWindow, TopDimensionGroup } from '../connections-types';

const CHART_HEIGHT = 240;
const MS_PER_DAY = 86_400_000;
const LOAD_DECIMALS = 2;
// An idle instance reports 0 everywhere; a 0-0 axis would draw no grid
const MIN_Y_MAX = 1;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** UTC ticks, as MetricChart; ranges over a day show the date. */
function formatTick(date: Date, showDate: boolean): string {
  const time = `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  return showDate ? `${pad(date.getUTCMonth() + 1)}/${pad(date.getUTCDate())} ${time}` : time;
}

function formatLoad(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(LOAD_DECIMALS);
}

interface DashboardProps {
  instance: DbInstance;
  timeWindow: InsightsWindow;
}

/** DB load as the console's "Database load" chart; the emulator cannot slice it by waits. */
function DbLoadChart({ instance, timeWindow }: DashboardProps) {
  const load = useDbLoad(instance.resourceId, timeWindow);
  const series = (load.data ?? []).filter((metric) => metric.points.length > 0);
  const maxValue = Math.max(
    MIN_Y_MAX,
    ...series.flatMap((metric) => metric.points.map((point) => point.value)),
  );
  const showDate = timeWindow.endTime.getTime() - timeWindow.startTime.getTime() > MS_PER_DAY;

  return (
    <Container
      header={
        <Header variant="h2" description="Average active sessions (AAS) from Performance Insights.">
          DB load
        </Header>
      }
    >
      <AreaChart
        ariaLabel="DB load"
        height={CHART_HEIGHT}
        xScaleType="time"
        xDomain={[timeWindow.startTime, timeWindow.endTime]}
        yDomain={[0, maxValue]}
        xTickFormatter={(date) => formatTick(date, showDate)}
        yTickFormatter={formatLoad}
        yTitle="Average active sessions"
        hideFilter
        statusType={load.isPending ? 'loading' : load.error ? 'error' : 'finished'}
        loadingText="Loading chart"
        errorText={load.error?.message ?? 'The DB load could not be loaded.'}
        recoveryText="Retry"
        onRecoveryClick={() => void load.refetch()}
        series={series.map((metric) => ({
          title: metric.label,
          type: 'area' as const,
          data: metric.points.map((point) => ({ x: new Date(point.timestamp), y: point.value })),
          valueFormatter: formatLoad,
        }))}
        empty={
          <Box textAlign="center" color="inherit">
            <b>No data available.</b>
            <Box variant="p" color="inherit">
              Try adjusting the dashboard time range.
            </Box>
          </Box>
        }
      />
    </Container>
  );
}

const DIMENSION_COLUMNS: Record<TopDimensionGroup, { header: string; dimension: string }> = {
  'db.sql_tokenized': { header: 'SQL statements', dimension: 'db.sql_tokenized.statement' },
  'db.wait_event': { header: 'Waits', dimension: 'db.wait_event.name' },
};

function TopDimensionsTable({
  instance,
  timeWindow,
  group,
}: DashboardProps & { group: TopDimensionGroup }) {
  const keys = useTopDimensions(instance.resourceId, group, timeWindow);
  const column = DIMENSION_COLUMNS[group];
  return (
    <Table
      variant="embedded"
      items={keys.data ?? []}
      trackBy={(key) => JSON.stringify(key.dimensions)}
      loading={keys.isPending}
      loadingText="Loading"
      wrapLines
      ariaLabels={{ tableLabel: column.header }}
      columnDefinitions={[
        {
          id: 'dimension',
          header: column.header,
          cell: (key) => key.dimensions[column.dimension] ?? EMPTY_VALUE,
          isRowHeader: true,
        },
        { id: 'load', header: 'Load by waits (AAS)', cell: (key) => formatLoad(key.total) },
      ]}
      empty={
        <Box textAlign="center" color="inherit">
          <b>No data</b>
          <Box variant="p" color="inherit">
            {keys.error ? keys.error.message : 'No data was recorded for the selected time range.'}
          </Box>
        </Box>
      }
    />
  );
}

/** The "Database Instance Dashboard" of one instance (built without a capture). */
export function InstanceDashboard({ instance, timeWindow }: DashboardProps) {
  return (
    <SpaceBetween size="l">
      <Header
        variant="h2"
        description={`${formatEngine(instance.engine)} ${instance.engineVersion} - ${instance.instanceClass}`}
      >
        {instance.id}
      </Header>
      <DbLoadChart instance={instance} timeWindow={timeWindow} />
      <Container>
        <Tabs
          ariaLabel="Top dimensions"
          tabs={[
            {
              id: 'sql',
              label: 'Top SQL',
              content: (
                <TopDimensionsTable
                  instance={instance}
                  timeWindow={timeWindow}
                  group="db.sql_tokenized"
                />
              ),
            },
            {
              id: 'waits',
              label: 'Top waits',
              content: (
                <TopDimensionsTable
                  instance={instance}
                  timeWindow={timeWindow}
                  group="db.wait_event"
                />
              ),
            },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}
