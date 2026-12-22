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
import { NAT_GATEWAY_METRICS } from './nat-gateway-metrics';
import { useNatGatewayMetrics } from './nat-gateways-queries';

const DEFAULT_RANGE: MetricTimeRangeId = '1h';
const GRAPHS_PER_ROW = 3;

/** The gateway's CloudWatch graphs, one per metric that Amazon VPC publishes for it. */
export function MonitoringTab({ natGatewayId }: { natGatewayId: string }) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const { data, error, isPending, isFetching, refetch } = useNatGatewayMetrics(natGatewayId, range);
  // Until the first answer arrives, the axis shows the window the query is reading
  const timeWindow = data?.window ?? metricTimeWindow(range);
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Amazon VPC sends the metrics of an available NAT gateway to Amazon CloudWatch every minute."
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
          Monitoring
        </Header>
      }
    >
      {error ? (
        <ResourceErrorAlert error={error} resourceLabel="metrics" onRetry={() => void refetch()} />
      ) : (
        <ColumnLayout columns={GRAPHS_PER_ROW}>
          {NAT_GATEWAY_METRICS.map((metric) => (
            <section key={metric.name} aria-label={metric.title}>
              <Header variant="h3">{metric.title}</Header>
              <MetricChart
                series={(data?.series ?? []).filter((series) => series.label === metric.name)}
                startTime={timeWindow.startTime}
                endTime={timeWindow.endTime}
                status={isPending ? 'loading' : 'finished'}
                ariaLabel={`${metric.title} graph`}
                unit={metric.unit}
              />
            </section>
          ))}
        </ColumnLayout>
      )}
    </Container>
  );
}
