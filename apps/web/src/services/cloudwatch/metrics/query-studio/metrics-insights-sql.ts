/** Metrics Insights' aggregate functions, in the console's order. */
export const INSIGHTS_STATISTICS = ['AVG', 'SUM', 'MIN', 'MAX', 'COUNT'] as const;
export type InsightsStatistic = (typeof INSIGHTS_STATISTICS)[number];

export const INSIGHTS_STATISTIC_LABELS: Readonly<Record<InsightsStatistic, string>> = {
  AVG: 'Average',
  SUM: 'Sum',
  MIN: 'Minimum',
  MAX: 'Maximum',
  COUNT: 'Sample count',
};

export type FilterOperator = '=' | '!=';

export interface DimensionFilter {
  key: string;
  operator: FilterOperator;
  value: string;
}

export type SortDirection = 'ASC' | 'DESC';

/** The query builder's settings, which become one SELECT statement. */
export interface InsightsQuery {
  namespace: string;
  metricName: string;
  statistic: InsightsStatistic;
  filters: DimensionFilter[];
  groupBy: string[];
  /** Null: no ORDER BY. */
  orderBy: { statistic: InsightsStatistic; direction: SortDirection } | null;
  /** Empty: no LIMIT. */
  limit: string;
}

/** Metrics Insights returns at most 500 series per query. */
export const MAX_QUERY_LIMIT = 500;
const PLAIN_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;
const WHOLE_NUMBER = /^\d+$/;

export function createInsightsQuery(): InsightsQuery {
  return {
    namespace: '',
    metricName: '',
    statistic: 'AVG',
    filters: [],
    groupBy: [],
    orderBy: null,
    limit: '',
  };
}

function doubleQuote(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

/** Names with other characters than letters, digits and underscores are double-quoted. */
export function quoteIdentifier(name: string): string {
  return PLAIN_IDENTIFIER.test(name) ? name : doubleQuote(name);
}

/** A string literal; a single quote inside is doubled. */
export function quoteString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function completeFilters(filters: readonly DimensionFilter[]): DimensionFilter[] {
  return filters.filter((filter) => filter.key.trim() !== '');
}

/** The builder's errors by field; an empty object when the query can run. */
export function validateInsightsQuery(query: InsightsQuery): Partial<Record<string, string>> {
  const errors: Partial<Record<string, string>> = {};
  if (!query.namespace.trim()) errors.namespace = 'Choose a namespace.';
  if (!query.metricName.trim()) errors.metricName = 'Choose a metric.';
  const limit = query.limit.trim();
  if (limit) {
    const value = Number(limit);
    if (!WHOLE_NUMBER.test(limit) || value < 1 || value > MAX_QUERY_LIMIT) {
      errors.limit = `Enter a whole number from 1 to ${MAX_QUERY_LIMIT}.`;
    }
  }
  return errors;
}

/** The SELECT statement, as the console's builder writes it in the editor. */
export function buildInsightsSql(query: InsightsQuery): string {
  const parts = [
    `SELECT ${query.statistic}(${quoteIdentifier(query.metricName.trim())})`,
    // Namespaces such as AWS/EC2 always need quotes
    `FROM ${doubleQuote(query.namespace.trim())}`,
  ];
  const filters = completeFilters(query.filters);
  if (filters.length > 0) {
    const conditions = filters.map(
      (filter) =>
        `${quoteIdentifier(filter.key.trim())} ${filter.operator} ${quoteString(filter.value)}`,
    );
    parts.push(`WHERE ${conditions.join(' AND ')}`);
  }
  if (query.groupBy.length > 0) {
    parts.push(`GROUP BY ${query.groupBy.map(quoteIdentifier).join(', ')}`);
  }
  if (query.orderBy) {
    parts.push(`ORDER BY ${query.orderBy.statistic}() ${query.orderBy.direction}`);
  }
  if (query.limit.trim()) parts.push(`LIMIT ${query.limit.trim()}`);
  return parts.join(' ');
}
