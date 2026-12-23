import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { MetricChart } from '../../../../components/MetricChart';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../../components/metric-time-range';
import { MetricTimeRangeControl } from '../../../../components/MetricTimeRangeControl';
import { useMetricData } from '../../../cloudwatch/metrics/metrics-queries';
import type { GraphedMetric } from '../../../cloudwatch/metrics/metrics-types';
import { relativeRange } from '../../../cloudwatch/time-range/graph-time-range';

interface SampleMetricDataProps {
  metric: GraphedMetric;
  unit: string;
  /** Null while the threshold field holds no number. */
  threshold: number | null;
  onAddToDashboard: () => void;
}

/** "Sample metric data": the metric the alarm watches, with the threshold as a line. */
export function SampleMetricData({
  metric,
  unit,
  threshold,
  onAddToDashboard,
}: SampleMetricDataProps) {
  const [range, setRange] = useState<MetricTimeRangeId>('3h');
  const { data, error, isPending, refetch } = useMetricData(relativeRange(range), [metric]);
  const timeWindow = data ?? metricTimeWindow(range);
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The metric of the instance that this alarm watches."
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <MetricTimeRangeControl value={range} onChange={setRange} />
              <Button formAction="none" onClick={onAddToDashboard}>
                Add to dashboard
              </Button>
            </SpaceBetween>
          }
        >
          Sample metric data
        </Header>
      }
    >
      <MetricChart
        series={data?.series ?? []}
        startTime={timeWindow.startTime}
        endTime={timeWindow.endTime}
        status={isPending ? 'loading' : error ? 'error' : 'finished'}
        errorText={error?.message}
        onRecoveryClick={() => void refetch()}
        ariaLabel="Sample metric data graph"
        unit={unit}
        thresholds={threshold === null ? [] : [{ label: 'Threshold', value: threshold }]}
      />
    </Container>
  );
}
