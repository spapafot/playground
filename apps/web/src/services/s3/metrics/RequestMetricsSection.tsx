import Box from '@cloudscape-design/components/box';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { MetricChart } from '../../../components/MetricChart';
import { metricTimeWindow, type MetricTimeRangeId } from '../../../components/metric-time-range';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { describeObjectFilter } from '../filters/object-filter';
import { type MetricsFilter, useRequestMetrics } from './metrics-api';

const DEFAULT_RANGE: MetricTimeRangeId = '1h';
const CHART_COLUMNS = 3;

/** The console's request charts, by the id of the series the API returns. */
const CHARTS = [
  { id: 'allRequests', title: 'All requests (Count, sum)' },
  { id: 'getRequests', title: 'Get requests (Count, sum)' },
  { id: 'putRequests', title: 'Put requests (Count, sum)' },
  { id: 'deleteRequests', title: 'Delete requests (Count, sum)' },
  { id: 'headRequests', title: 'Head requests (Count, sum)' },
  { id: 'postRequests', title: 'Post requests (Count, sum)' },
  { id: 'listRequests', title: 'List requests (Count, sum)' },
  { id: 'bytesDownloaded', title: 'Bytes downloaded (Bytes, sum)' },
  { id: 'bytesUploaded', title: 'Bytes uploaded (Bytes, sum)' },
  { id: 'clientErrors', title: '4xx errors (Count, sum)' },
  { id: 'serverErrors', title: '5xx errors (Count, sum)' },
  { id: 'firstByteLatency', title: 'First byte latency (Milliseconds, average)' },
  { id: 'totalRequestLatency', title: 'Total request latency (Milliseconds, average)' },
];

interface RequestChartsProps {
  bucketName: string;
  filterName: string;
  range: MetricTimeRangeId;
}

function RequestCharts({ bucketName, filterName, range }: RequestChartsProps) {
  const query = useRequestMetrics(bucketName, filterName, range);
  const { startTime, endTime } = query.data?.window ?? metricTimeWindow(range);
  const loadStatus = query.isError ? 'error' : 'finished';
  return (
    <ColumnLayout columns={CHART_COLUMNS}>
      {CHARTS.map(({ id, title }) => (
        <div key={id}>
          <Box variant="h4">{title}</Box>
          <MetricChart
            series={query.data?.metrics.filter((series) => series.id === id) ?? []}
            startTime={startTime}
            endTime={endTime}
            status={query.isPending ? 'loading' : loadStatus}
            errorText={query.error?.message}
            onRecoveryClick={() => void query.refetch()}
            ariaLabel={title}
            hideLegend
          />
        </div>
      ))}
    </ColumnLayout>
  );
}

interface RequestMetricsSectionProps {
  bucketName: string;
  filters: MetricsFilter[];
}

/** The graphs of one metrics filter. Without a filter S3 publishes no request metrics. */
export function RequestMetricsSection({ bucketName, filters }: RequestMetricsSectionProps) {
  const [range, setRange] = useState<MetricTimeRangeId>(DEFAULT_RANGE);
  const [chosenName, setChosenName] = useState<string | null>(null);
  const [firstFilter] = filters;
  const filter = filters.find(({ name }) => name === chosenName) ?? firstFilter;
  const options = filters.map((item) => ({
    value: item.name,
    label: item.name,
    description: describeObjectFilter(item.filter, item.accessPointArn).join(', '),
  }));

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={
            'Monitor requests to quickly identify and act on operational issues. Choose a filter ' +
            'to see the request metrics of the objects it matches.'
          }
          actions={filter && <MetricTimeRangeControl value={range} onChange={setRange} />}
        >
          Request metrics
        </Header>
      }
    >
      {filter ? (
        <SpaceBetween size="l">
          <FormField label="Filter">
            <Select
              selectedOption={options.find((option) => option.value === filter.name) ?? null}
              options={options}
              onChange={({ detail }) => setChosenName(detail.selectedOption.value ?? null)}
            />
          </FormField>
          <RequestCharts bucketName={bucketName} filterName={filter.name} range={range} />
        </SpaceBetween>
      ) : (
        <Box color="text-body-secondary">
          Create a filter to start publishing request metrics for this bucket.
        </Box>
      )}
    </Container>
  );
}
