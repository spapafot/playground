import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { MetricChart } from '../../../components/MetricChart';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import type { FunctionMetrics } from '../lambda-types';
import { formatMetricValue, type MetricWidget } from './metric-widgets';

const WIDGETS_PER_ROW = 3;

interface MetricWidgetsContainerProps {
  title: string;
  description: string;
  range: MetricTimeRangeId;
  onRangeChange: (range: MetricTimeRangeId) => void;
  result: UseQueryResult<FunctionMetrics, ApiError>;
  buildWidgets: (metrics: FunctionMetrics['metrics']) => MetricWidget[];
}

/** A grid of CloudWatch metric widgets with the console's time range and refresh controls. */
export function MetricWidgetsContainer({
  title,
  description,
  range,
  onRangeChange,
  result,
  buildWidgets,
}: MetricWidgetsContainerProps) {
  const { data, error, isPending, isFetching, refetch } = result;
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);
  const widgets = buildWidgets(data?.metrics ?? []);

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={description}
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <MetricTimeRangeControl value={range} onChange={onRangeChange} />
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
