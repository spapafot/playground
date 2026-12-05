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
import { useFunctionMetrics } from '../lambda-queries';
import { buildMetricWidgets, formatMetricValue } from './metric-widgets';

/** The console's dashboard opens on 3 hours. */
const DEFAULT_RANGE: MetricTimeRangeId = '3h';
const WIDGETS_PER_ROW = 3;

interface FunctionMetricsContainerProps {
  functionName: string;
}

/** The metric widgets of the console's Monitor dashboard, read from CloudWatch. */
export function FunctionMetricsContainer({ functionName }: FunctionMetricsContainerProps) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useFunctionMetrics(functionName, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);
  const widgets = buildMetricWidgets(data?.metrics ?? []);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Lambda sends runtime metrics for your functions to Amazon CloudWatch. The metrics shown are an aggregate view of all function runtime activity."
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
        <ResourceErrorAlert error={error} resourceLabel="metrics" onRetry={() => void refetch()} />
      ) : (
        <ColumnLayout columns={WIDGETS_PER_ROW}>
          {widgets.map((widget) => (
            <section key={widget.id} aria-label={widget.title}>
              <Header variant="h3">{widget.title}</Header>
              <MetricChart
                series={widget.series}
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
