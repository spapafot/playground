import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../../api/client';
import type { MetricSeries } from '../../../../components/MetricChart';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../../../components/metric-time-range';
import { metricsApi } from '../../../cloudwatch/metrics/metrics-api';
import type { MetricDataQuery } from '../../../cloudwatch/metrics/metrics-types';
import type { TableDetail } from '../../dynamodb-types';
import { DYNAMODB_NAMESPACE } from '../table-detail/TableAlarmsStatus';

export interface TableMetricWidget {
  id: string;
  title: string;
  unit: string;
  queries: MetricDataQuery[];
}

interface MetricSpec {
  id: string;
  metricName: string;
  stat: string;
  label: string;
  operation?: string;
}

function toQuery(tableName: string, period: number, spec: MetricSpec): MetricDataQuery {
  return {
    id: spec.id,
    namespace: DYNAMODB_NAMESPACE,
    metricName: spec.metricName,
    stat: spec.stat,
    period,
    label: spec.label,
    dimensions: [
      { name: 'TableName', value: tableName },
      ...(spec.operation ? [{ name: 'Operation', value: spec.operation }] : []),
    ],
  };
}

function capacityWidget(
  table: TableDetail,
  period: number,
  kind: 'Read' | 'Write',
): TableMetricWidget {
  const prefix = kind.toLowerCase();
  const specs: MetricSpec[] = [
    {
      id: `${prefix}Consumed`,
      metricName: `Consumed${kind}CapacityUnits`,
      stat: 'Sum',
      label: 'Consumed',
    },
    ...(table.billingMode === 'PROVISIONED'
      ? [
          {
            id: `${prefix}Provisioned`,
            metricName: `Provisioned${kind}CapacityUnits`,
            stat: 'Average',
            label: 'Provisioned',
          },
        ]
      : []),
  ];
  return {
    id: `${prefix}-usage`,
    title: `${kind} usage (units)`,
    unit: 'Count',
    queries: specs.map((spec) => toQuery(table.name, period, spec)),
  };
}

const LATENCY_OPERATIONS = [
  { operation: 'GetItem', title: 'Get latency' },
  { operation: 'PutItem', title: 'Put latency' },
  { operation: 'Query', title: 'Query latency' },
  { operation: 'Scan', title: 'Scan latency' },
] as const;

/** The graphs of the Monitor tab, limited to the metrics the emulator publishes. */
export function buildTableMetricWidgets(table: TableDetail, period: number): TableMetricWidget[] {
  return [
    capacityWidget(table, period, 'Read'),
    capacityWidget(table, period, 'Write'),
    ...LATENCY_OPERATIONS.map(({ operation, title }) => ({
      id: `latency-${operation}`,
      title: `${title} (milliseconds)`,
      unit: 'Milliseconds',
      queries: [
        toQuery(table.name, period, {
          id: `latency${operation}`,
          metricName: 'SuccessfulRequestLatency',
          stat: 'Average',
          label: 'Average',
          operation,
        }),
      ],
    })),
    {
      id: 'returned-items',
      title: 'Returned item count',
      unit: 'Count',
      queries: (['Query', 'Scan'] as const).map((operation) =>
        toQuery(table.name, period, {
          id: `returned${operation}`,
          metricName: 'ReturnedItemCount',
          stat: 'Sum',
          label: operation,
          operation,
        }),
      ),
    },
    {
      id: 'conditional-check-failed',
      title: 'Conditional check failed requests',
      unit: 'Count',
      queries: [
        toQuery(table.name, period, {
          id: 'conditionalCheckFailed',
          metricName: 'ConditionalCheckFailedRequests',
          stat: 'Sum',
          label: 'Requests',
        }),
      ],
    },
  ];
}

export interface TableMetrics {
  /** The window the metrics were read for, so the graphs' time axis matches the data. */
  window: MetricTimeWindow;
  widgets: TableMetricWidget[];
  series: MetricSeries[];
}

/** One GetMetricData call for every graph; the window ends at the moment of each fetch. */
export function useTableMetrics(
  table: TableDetail,
  range: MetricTimeRangeId,
): UseQueryResult<TableMetrics, ApiError> {
  return useQuery<TableMetrics, ApiError>({
    queryKey: ['dynamodb', 'tables', table.name, 'metrics', range, table.billingMode],
    queryFn: async () => {
      const window = metricTimeWindow(range);
      const widgets = buildTableMetricWidgets(table, window.period);
      const series = await metricsApi.getMetricData({
        startTime: window.startTime.toISOString(),
        endTime: window.endTime.toISOString(),
        queries: widgets.flatMap((widget) => widget.queries),
      });
      return { window, widgets, series };
    },
  });
}
