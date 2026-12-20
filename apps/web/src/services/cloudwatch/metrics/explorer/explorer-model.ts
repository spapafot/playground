import type { MetricSeries } from '../../../../components/MetricChart';
import type { MetricExpressionQuery, MetricSummary } from '../metrics-types';
import {
  buildInsightsSql,
  INSIGHTS_STATISTIC_LABELS,
  type InsightsStatistic,
} from '../query-studio/metrics-insights-sql';

/** The most graphs "Split by" draws; the console pages through more. */
export const MAX_SPLIT_GRAPHS = 12;
const SINGLE_GRAPH_ID = 'all';
const SPLIT_ID_PREFIX = 'split';

export interface ExplorerFilter {
  key: string;
  value: string;
}

/** Explorer's settings: one metric, filtered, aggregated and split by its dimensions. */
export interface ExplorerSettings {
  namespace: string;
  metricName: string;
  statistic: InsightsStatistic;
  /** "From": only metrics with these dimension values. */
  filters: ExplorerFilter[];
  /** "Aggregate by": empty aggregates across all metrics, a key draws one line per value. */
  aggregateBy: string;
  /** "Split by": empty draws one graph, a key draws one graph per value. */
  splitBy: string;
}

export interface ExplorerGraph {
  id: string;
  title: string;
  query: MetricExpressionQuery;
  /** The label of a line when the query answers a single, unnamed series. */
  defaultLabel: string;
}

export function createExplorerSettings(): ExplorerSettings {
  return {
    namespace: '',
    metricName: '',
    statistic: 'AVG',
    filters: [],
    aggregateBy: '',
    splitBy: '',
  };
}

export function isComplete(settings: ExplorerSettings): boolean {
  return settings.namespace !== '' && settings.metricName !== '';
}

function toSql(settings: ExplorerSettings, extraFilter?: ExplorerFilter): string {
  const filters = [...settings.filters, ...(extraFilter ? [extraFilter] : [])]
    .filter((filter) => filter.key !== '' && filter.value !== '')
    .map((filter) => ({ ...filter, operator: '=' as const }));
  return buildInsightsSql({
    namespace: settings.namespace,
    metricName: settings.metricName,
    statistic: settings.statistic,
    filters,
    groupBy: settings.aggregateBy ? [settings.aggregateBy] : [],
    orderBy: null,
    limit: '',
  });
}

/** One graph, or one per value of the "Split by" dimension (up to MAX_SPLIT_GRAPHS). */
export function buildExplorerGraphs(
  settings: ExplorerSettings,
  splitValues: readonly string[],
  period: number,
): ExplorerGraph[] {
  if (!isComplete(settings)) return [];
  const statistic = INSIGHTS_STATISTIC_LABELS[settings.statistic];
  const defaultLabel = `${statistic} of ${settings.metricName}`;
  if (!settings.splitBy) {
    return [
      {
        id: SINGLE_GRAPH_ID,
        title: `${settings.metricName} (${statistic})`,
        query: { id: SINGLE_GRAPH_ID, expression: toSql(settings), period },
        defaultLabel,
      },
    ];
  }
  return splitValues.slice(0, MAX_SPLIT_GRAPHS).map((value, index) => {
    const id = `${SPLIT_ID_PREFIX}${index}`;
    return {
      id,
      title: `${settings.splitBy}: ${value}`,
      query: {
        id,
        expression: toSql(settings, { key: settings.splitBy, value }),
        period,
      },
      defaultLabel,
    };
  });
}

/** The series of one graph: its query's first series is the id, the others "<id>_<n>". */
export function seriesOfGraph(
  graph: ExplorerGraph,
  series: readonly MetricSeries[],
): MetricSeries[] {
  return series
    .filter((item) => item.id === graph.id || item.id.startsWith(`${graph.id}_`))
    .map((item) => (item.label === graph.id ? { ...item, label: graph.defaultLabel } : item));
}

/**
 * Whether a graph still waits for its own data. While a query for new settings loads, the data
 * of the earlier settings stays on screen; a graph with none of its series in it (a new split
 * value, say) would otherwise say it has no data before its query has answered.
 */
export function isWaitingForOwnSeries(
  result: { isFetching: boolean; isPlaceholderData: boolean; data?: unknown },
  ownSeries: readonly MetricSeries[],
): boolean {
  if (result.isFetching && result.data === undefined) return true;
  return result.isPlaceholderData && ownSeries.length === 0;
}

/** The values of the "Split by" dimension among the metrics that match the "From" filters. */
export function splitValues(
  settings: ExplorerSettings,
  metrics: readonly MetricSummary[],
): string[] {
  if (!settings.splitBy) return [];
  const values = metrics
    .filter(
      (metric) =>
        metric.namespace === settings.namespace &&
        metric.metricName === settings.metricName &&
        settings.filters.every(
          (filter) =>
            !filter.key ||
            !filter.value ||
            metric.dimensions.some(
              (dimension) => dimension.name === filter.key && dimension.value === filter.value,
            ),
        ),
    )
    .flatMap((metric) =>
      metric.dimensions
        .filter((dimension) => dimension.name === settings.splitBy)
        .map((dimension) => dimension.value),
    );
  return [...new Set(values)].sort((first, second) => first.localeCompare(second));
}
