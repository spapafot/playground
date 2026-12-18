import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import MixedLineBarChart from '@cloudscape-design/components/mixed-line-bar-chart';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EmptyState } from '../../../../components/EmptyState';
import { MetricChart } from '../../../../components/MetricChart';
import type { QueryChart } from './insights-chart-model';

const CHART_HEIGHT = 300;
const MS_PER_MINUTE = 60_000;

function timeDomain(chart: Extract<QueryChart, { kind: 'line' }>): { start: Date; end: Date } {
  const times = chart.series.flatMap((series) =>
    series.points.map((point) => Date.parse(point.timestamp)),
  );
  const start = Math.min(...times);
  const end = Math.max(...times);
  // One bin has no width of its own, so it gets a minute on each side
  return start === end
    ? { start: new Date(start - MS_PER_MINUTE), end: new Date(end + MS_PER_MINUTE) }
    : { start: new Date(start), end: new Date(end) };
}

function BarChart({ chart }: { chart: Extract<QueryChart, { kind: 'bar' }> }) {
  return (
    <SpaceBetween size="xs">
      <MixedLineBarChart
        series={chart.series.map((series) => ({
          type: 'bar' as const,
          title: series.title,
          data: chart.categories.flatMap((category, index) => {
            const value = series.values[index];
            return value === null || value === undefined ? [] : [{ x: category, y: value }];
          }),
        }))}
        xDomain={chart.categories}
        xScaleType="categorical"
        height={CHART_HEIGHT}
        hideFilter
        ariaLabel="Query results chart"
        empty={<Box textAlign="center">No numbers to chart.</Box>}
      />
      {chart.hiddenGroups > 0 && (
        <Box color="text-body-secondary" fontSize="body-s">
          The chart shows the first {chart.categories.length} groups; {chart.hiddenGroups} more are
          in the Logs tab.
        </Box>
      )}
    </SpaceBetween>
  );
}

/** The Visualization tab (built without a capture): a chart of the stats results. */
export function InsightsVisualization({ chart }: { chart: QueryChart | null }) {
  if (!chart) {
    return (
      <Container>
        <EmptyState
          title="No visualization"
          description="Add a stats command to the query to visualize its results."
        />
      </Container>
    );
  }
  const domain = chart.kind === 'line' ? timeDomain(chart) : null;
  return (
    <Container header={<Header variant="h2">Visualization</Header>}>
      {chart.kind === 'line' && domain ? (
        <MetricChart
          series={chart.series}
          startTime={domain.start}
          endTime={domain.end}
          status="finished"
          ariaLabel="Query results chart"
          height={CHART_HEIGHT}
        />
      ) : chart.kind === 'bar' ? (
        <BarChart chart={chart} />
      ) : null}
    </Container>
  );
}
