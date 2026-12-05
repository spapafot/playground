import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { MetricChart, type MetricThreshold } from '../../../components/MetricChart';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { useMetricData } from './metrics-queries';
import type { GraphedMetric } from './metrics-types';

const UNTITLED_GRAPH = 'Untitled graph';

interface MetricGraphPanelProps {
  metrics: readonly GraphedMetric[];
  range: MetricTimeRangeId;
  onRangeChange: (range: MetricTimeRangeId) => void;
  ariaLabel: string;
  /** Defaults to the metric name when one metric is graphed, else "Untitled graph". */
  title?: string;
  /** h3 where the graph sits inside another container, as the alarm preview does. */
  headerVariant?: 'h2' | 'h3';
  description?: ReactNode;
  thresholds?: readonly MetricThreshold[];
  height?: number;
}

/** The graph above the console's metric tabs: title, time range, UTC note, refresh, chart. */
export function MetricGraphPanel({
  metrics,
  range,
  onRangeChange,
  ariaLabel,
  title,
  headerVariant = 'h2',
  description,
  thresholds,
  height,
}: MetricGraphPanelProps) {
  const metricData = useMetricData(range, metrics);
  const fallbackWindow = metricTimeWindow(range);
  const graphTitle = title ?? (metrics.length === 1 ? metrics[0]?.metricName : UNTITLED_GRAPH);

  return (
    <Container
      header={
        <Header
          variant={headerVariant}
          description={description}
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <MetricTimeRangeControl
                value={range}
                onChange={onRangeChange}
                label="Date time range"
              />
              <Box color="text-body-secondary">UTC timezone</Box>
              <Button
                iconName="refresh"
                ariaLabel="Refresh"
                disabled={metrics.length === 0}
                loading={metricData.isFetching}
                onClick={() => void metricData.refetch()}
              />
            </SpaceBetween>
          }
        >
          {graphTitle}
        </Header>
      }
    >
      {metrics.length === 0 ? (
        <Box textAlign="center" color="inherit" padding={{ vertical: 'xxl' }}>
          <b>Your CloudWatch graph is empty.</b>
          <Box variant="p" color="inherit">
            Select some metrics to appear here.
          </Box>
        </Box>
      ) : (
        <MetricChart
          series={metricData.data?.series ?? []}
          startTime={metricData.data?.startTime ?? fallbackWindow.startTime}
          endTime={metricData.data?.endTime ?? fallbackWindow.endTime}
          status={metricData.isError ? 'error' : metricData.isPending ? 'loading' : 'finished'}
          errorText={metricData.error?.message}
          onRecoveryClick={() => void metricData.refetch()}
          ariaLabel={ariaLabel}
          thresholds={thresholds}
          height={height}
        />
      )}
    </Container>
  );
}
