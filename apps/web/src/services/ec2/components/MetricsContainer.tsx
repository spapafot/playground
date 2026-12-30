import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { ApiError } from '../../../api/client';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../../components/metric-time-range';
import { MetricChart, type MetricSeries } from '../../../components/MetricChart';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';

const WIDGETS_PER_ROW = 3;

export const DEFAULT_METRIC_RANGE: MetricTimeRangeId = '1h';

export interface MetricsResult {
  window: MetricTimeWindow;
  metrics: MetricSeries[];
}

export interface MetricWidget {
  /** The start of the ids of the series in this graph; most graphs have one series. */
  id: string;
  title: string;
  unit: string;
  /** The ends of the y axis, for a metric that has only a few values, such as 0 and 1. */
  yDomain?: readonly [number, number];
}

interface MetricsContainerProps {
  title: string;
  description?: string;
  widgets: readonly MetricWidget[];
  range: MetricTimeRangeId;
  onRangeChange: (range: MetricTimeRangeId) => void;
  query: UseQueryResult<MetricsResult, ApiError>;
  /** Buttons after the time range and refresh. */
  actions?: ReactNode;
  /** Shown in place of the graphs while there is nothing to graph. */
  empty?: ReactNode;
}

function MetricGraphs({
  widgets,
  range,
  query,
}: Pick<MetricsContainerProps, 'widgets' | 'range' | 'query'>) {
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = query.data?.window ?? metricTimeWindow(range);
  return (
    <ColumnLayout columns={WIDGETS_PER_ROW}>
      {widgets.map((widget) => (
        <section key={widget.id} aria-label={widget.title}>
          <Header variant="h3">{widget.title}</Header>
          <MetricChart
            series={(query.data?.metrics ?? []).filter((metric) => metric.id.startsWith(widget.id))}
            startTime={timeWindow.startTime}
            endTime={timeWindow.endTime}
            status={query.isPending ? 'loading' : 'finished'}
            ariaLabel={`${widget.title} graph`}
            unit={widget.unit}
            yDomain={widget.yDomain}
          />
        </section>
      ))}
    </ColumnLayout>
  );
}

/** The graphs of a Monitoring tab under the time range and refresh controls. */
export function MetricsContainer({
  title,
  description,
  widgets,
  range,
  onRangeChange,
  query,
  actions,
  empty,
}: MetricsContainerProps) {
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
                loading={query.isFetching && !query.isPending}
                onClick={() => void query.refetch()}
              />
              {actions}
            </SpaceBetween>
          }
        >
          {title}
        </Header>
      }
    >
      {query.error ? (
        <ResourceErrorAlert
          error={query.error}
          resourceLabel="metrics"
          onRetry={() => void query.refetch()}
        />
      ) : (
        (empty ?? <MetricGraphs widgets={widgets} range={range} query={query} />)
      )}
    </Container>
  );
}
