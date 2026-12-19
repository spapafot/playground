import { DEFAULT_PERIOD_SECONDS, DEFAULT_STATISTIC } from './metrics-format';
import { metricsAtLocation, type BrowseLocation } from './metrics-model';
import { createInsightsQuery, type InsightsQuery } from './query-studio/metrics-insights-sql';
import type { MetricSummary } from './metrics-types';

/** One entry of the Add math menu; `expression` gets the graphed metric ids. */
export interface MathTemplate {
  id: string;
  text: string;
  /** How many metric rows the expression needs. */
  minimumMetrics: number;
  expression: (metricIds: readonly string[]) => string;
}

export const EMPTY_EXPRESSION_ID = 'empty';

const firstId = (metricIds: readonly string[]) => metricIds[0] ?? 'm1';

/** The Add math menu's common functions, all checked against the emulator. */
export const MATH_TEMPLATES: readonly MathTemplate[] = [
  {
    id: 'sum',
    text: 'Sum of all metrics: SUM',
    minimumMetrics: 1,
    expression: () => 'SUM(METRICS())',
  },
  {
    id: 'avg',
    text: 'Average of all metrics: AVG',
    minimumMetrics: 1,
    expression: () => 'AVG(METRICS())',
  },
  {
    id: 'min',
    text: 'Minimum of all metrics: MIN',
    minimumMetrics: 1,
    expression: () => 'MIN(METRICS())',
  },
  {
    id: 'max',
    text: 'Maximum of all metrics: MAX',
    minimumMetrics: 1,
    expression: () => 'MAX(METRICS())',
  },
  {
    id: 'stddev',
    text: 'Standard deviation of all metrics: STDDEV',
    minimumMetrics: 1,
    expression: () => 'STDDEV(METRICS())',
  },
  {
    id: 'percentage',
    text: 'Percentage of the first metric in the first two: m1 * 100 / (m1 + m2)',
    minimumMetrics: 2,
    expression: (ids) => `${ids[0] ?? 'm1'} * 100 / (${ids[0] ?? 'm1'} + ${ids[1] ?? 'm2'})`,
  },
  {
    id: 'rate',
    text: 'Rate of change per second: RATE',
    minimumMetrics: 1,
    expression: (ids) => `RATE(${firstId(ids)})`,
  },
  {
    id: 'diff',
    text: 'Difference from the previous value: DIFF',
    minimumMetrics: 1,
    expression: (ids) => `DIFF(${firstId(ids)})`,
  },
  {
    id: 'running-sum',
    text: 'Running sum: RUNNING_SUM',
    minimumMetrics: 1,
    expression: (ids) => `RUNNING_SUM(${firstId(ids)})`,
  },
  {
    id: 'fill',
    text: 'Fill missing values with 0: FILL',
    minimumMetrics: 1,
    expression: (ids) => `FILL(${firstId(ids)}, 0)`,
  },
];

function doubleQuote(text: string): string {
  return `"${text.replaceAll('"', '\\"')}"`;
}

/**
 * The SEARCH() expression of the Browse tab's view: its namespace or dimension set and the search
 * text. Null when there is nothing to search, or when the text has a single quote, which a
 * SEARCH() expression can't hold.
 */
export function searchExpression(location: BrowseLocation, searchText: string): string | null {
  const terms = searchText.trim();
  if (terms.includes("'")) return null;
  let scope = '';
  if (location.namespace !== null) {
    // A dimension set is a schema; a namespace alone matches every dimension set in it
    scope =
      location.dimensionSetKey === null
        ? `Namespace=${doubleQuote(location.namespace)}`
        : `{${[location.namespace, ...splitDimensionSet(location.dimensionSetKey)]
            .map(doubleQuote)
            .join(',')}}`;
  }
  const query = [scope, terms].filter((part) => part !== '').join(' ');
  return query === ''
    ? null
    : `SEARCH('${query}', '${DEFAULT_STATISTIC}', ${DEFAULT_PERIOD_SECONDS})`;
}

function splitDimensionSet(key: string): string[] {
  return key === '' ? [] : key.split(',');
}

/**
 * The Add query builder for "Graph with SQL": the view's namespace, grouped by its dimension set,
 * and its metric when the view holds only one metric name.
 */
export function insightsQueryFor(
  metrics: readonly MetricSummary[],
  location: BrowseLocation,
  searchText: string,
): InsightsQuery {
  const visible = metricsAtLocation(metrics, location, searchText);
  const names = [...new Set(visible.map((metric) => metric.metricName))];
  return {
    ...createInsightsQuery(),
    namespace: location.namespace ?? '',
    metricName: names.length === 1 ? (names[0] ?? '') : '',
    groupBy: location.dimensionSetKey === null ? [] : splitDimensionSet(location.dimensionSetKey),
  };
}

export type ArgumentType = 'string' | 'number' | 'boolean';

export interface DataSourceArgument {
  type: ArgumentType;
  value: string;
}

const NUMBER_PATTERN = /^-?\d+(\.\d+)?$/;

/** A plain message for an argument that can't be sent, or undefined. */
export function argumentError(argument: DataSourceArgument): string | undefined {
  if (argument.type === 'number' && !NUMBER_PATTERN.test(argument.value.trim())) {
    return 'Enter a number, such as 5 or 2.5.';
  }
  if (argument.type === 'string' && argument.value.includes("'")) {
    return 'Arguments cannot hold a single quote.';
  }
  return undefined;
}

function argumentText(argument: DataSourceArgument): string {
  if (argument.type === 'number') return argument.value.trim();
  if (argument.type === 'boolean') return argument.value === 'true' ? 'true' : 'false';
  return `'${argument.value}'`;
}

/** LAMBDA('function', 'text', 5, true): the query CloudWatch sends to a Lambda data source. */
export function lambdaExpression(
  functionName: string,
  argumentsList: readonly DataSourceArgument[],
): string {
  return `LAMBDA(${[`'${functionName.trim()}'`, ...argumentsList.map(argumentText)].join(', ')})`;
}
