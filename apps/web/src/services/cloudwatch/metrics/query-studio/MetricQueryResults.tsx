import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Header from '@cloudscape-design/components/header';
import Table from '@cloudscape-design/components/table';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import { MetricChart, type MetricSeries } from '../../../../components/MetricChart';
import type { MetricDataResult } from '../metrics-types';

interface MetricQueryResultsProps {
  result: UseQueryResult<MetricDataResult, ApiError>;
  /** The label for a series that GetMetricData names only by its query id. */
  labelFor: (series: MetricSeries) => string;
  chartLabel: string;
  /** Hides the results table, for pages that show several small graphs. */
  hideTable?: boolean;
}

const VALUE_DECIMALS = 4;
const RESULTS_CHART_HEIGHT = 300;

function formatValue(value: number | undefined): string {
  if (value === undefined) return '-';
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(VALUE_DECIMALS)));
}

interface SeriesRow {
  id: string;
  label: string;
  count: number;
  minimum: number | undefined;
  maximum: number | undefined;
  latest: number | undefined;
}

function toRow(series: MetricSeries, label: string): SeriesRow {
  const values = series.points.map((point) => point.value);
  return {
    id: series.id,
    label,
    count: values.length,
    minimum: values.length > 0 ? Math.min(...values) : undefined,
    maximum: values.length > 0 ? Math.max(...values) : undefined,
    latest: values.at(-1),
  };
}

/** The graph and table of a query's series; a refused query shows the emulator's reason. */
export function MetricQueryResults({
  result,
  labelFor,
  chartLabel,
  hideTable,
}: MetricQueryResultsProps) {
  const series = (result.data?.series ?? []).map((item) => ({ ...item, label: labelFor(item) }));
  const rows = series
    .filter((item) => item.points.length > 0)
    .map((item) => toRow(item, item.label));
  const now = new Date();

  return (
    <SpaceBetween size="m">
      {result.error && (
        <Alert type="error" header="The query could not be run">
          {result.error.message}
        </Alert>
      )}
      <MetricChart
        series={series}
        startTime={result.data?.startTime ?? now}
        endTime={result.data?.endTime ?? now}
        status={result.isFetching && !result.data ? 'loading' : result.error ? 'error' : 'finished'}
        errorText={result.error?.message}
        ariaLabel={chartLabel}
        height={hideTable ? undefined : RESULTS_CHART_HEIGHT}
      />
      {!hideTable && (
        <Table<SeriesRow>
          variant="borderless"
          header={
            <Header variant="h3" counter={`(${rows.length})`}>
              Results
            </Header>
          }
          items={rows}
          trackBy="id"
          empty="The query returned no data in this time range."
          columnDefinitions={[
            { id: 'label', header: 'Label', cell: (row) => row.label, isRowHeader: true },
            { id: 'count', header: 'Data points', cell: (row) => row.count },
            { id: 'minimum', header: 'Minimum', cell: (row) => formatValue(row.minimum) },
            { id: 'maximum', header: 'Maximum', cell: (row) => formatValue(row.maximum) },
            { id: 'latest', header: 'Latest value', cell: (row) => formatValue(row.latest) },
          ]}
        />
      )}
    </SpaceBetween>
  );
}
