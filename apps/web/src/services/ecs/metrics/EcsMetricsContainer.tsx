import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { MetricChart } from '../../../components/MetricChart';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useEcsMetrics, type MetricsResource } from './ecs-metrics-queries';

const DEFAULT_RANGE: MetricTimeRangeId = '1h';
const WIDGETS_PER_ROW = 2;
const SMALL_VALUE = 0.1;
const SMALL_VALUE_DIGITS = 2;

/** Idle containers use a few thousandths of a percent, which two decimals would show as 0.00. */
function formatMetricValue(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return Math.abs(value) < SMALL_VALUE
    ? String(Number(value.toPrecision(SMALL_VALUE_DIGITS)))
    : value.toFixed(SMALL_VALUE_DIGITS);
}

/** One graph and the ids of the series it draws, as the metrics routes answer them. */
export interface EcsMetricWidget {
  title: string;
  unit: string;
  seriesIds: readonly string[];
}

interface EcsMetricsContainerProps {
  title: string;
  description: string;
  resource: MetricsResource;
  widgets: readonly EcsMetricWidget[];
}

/** The CloudWatch graphs of a cluster or a service, with the shared time range buttons. */
export function EcsMetricsContainer({
  title,
  description,
  resource,
  widgets,
}: EcsMetricsContainerProps) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useEcsMetrics(resource, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={description}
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
          {title}
        </Header>
      }
    >
      {error ? (
        <ResourceErrorAlert error={error} resourceLabel="metrics" onRetry={() => void refetch()} />
      ) : (
        <ColumnLayout columns={WIDGETS_PER_ROW}>
          {widgets.map((widget) => (
            <section key={widget.title} aria-label={widget.title}>
              <Header variant="h3">{widget.title}</Header>
              <MetricChart
                series={(data?.metrics ?? []).filter(({ id }) => widget.seriesIds.includes(id))}
                startTime={timeWindow.startTime}
                endTime={timeWindow.endTime}
                status={isPending ? 'loading' : 'finished'}
                ariaLabel={`${widget.title} graph`}
                unit={widget.unit}
                valueFormatter={formatMetricValue}
              />
            </section>
          ))}
        </ColumnLayout>
      )}
    </Container>
  );
}
