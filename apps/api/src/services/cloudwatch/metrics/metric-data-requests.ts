import type { MetricDataQuery, MetricExpressionQuery } from './metrics-service.js';

/** A Metrics Insights query is an expression that starts with SELECT. */
const INSIGHTS_QUERY_PATTERN = /^\s*SELECT\b/i;
/** Text inside quotes is a search term or a label, never a reference to another query. */
const QUOTED_TEXT_PATTERN = /'[^']*'|"[^"]*"/g;
const IDENTIFIER_PATTERN = /[A-Za-z_][A-Za-z0-9_]*/g;
/** METRICS() stands for every metric of the request, math expressions left out. */
const METRICS_FUNCTION_PATTERN = /\bMETRICS\s*\(/i;

/** Shown on a math expression that combines Metrics Insights queries. */
export const COMBINED_INSIGHTS_MESSAGE =
  'This expression uses more than one Metrics Insights query. The emulator runs each Metrics ' +
  'Insights query on its own, so their results can only be used in separate expressions.';

export interface MetricDataRequestPlan {
  /** The queries of each GetMetricData request, in query order within a request. */
  requests: MetricDataQuery[][];
  /** Expressions that are not sent, by query id, with the reason. */
  refused: Map<string, string>;
}

function isExpression(query: MetricDataQuery): query is MetricExpressionQuery {
  return 'expression' in query;
}

export function isInsightsQuery(query: MetricDataQuery): boolean {
  return isExpression(query) && INSIGHTS_QUERY_PATTERN.test(query.expression);
}

function returnsData(query: MetricDataQuery): boolean {
  return query.returnData ?? true;
}

/** The ids of the other queries a math or SEARCH expression uses. */
function referencedIds(
  query: MetricDataQuery,
  byId: ReadonlyMap<string, MetricDataQuery>,
  metricIds: readonly string[],
): string[] {
  if (!isExpression(query) || isInsightsQuery(query)) return [];
  const unquoted = query.expression.replace(QUOTED_TEXT_PATTERN, '');
  const ids = new Set(
    (unquoted.match(IDENTIFIER_PATTERN) ?? []).filter(
      (name) => name !== query.id && byId.has(name),
    ),
  );
  if (METRICS_FUNCTION_PATTERN.test(unquoted)) metricIds.forEach((id) => ids.add(id));
  return [...ids];
}

/**
 * Splits the queries of one graph into GetMetricData requests. The emulator takes one Metrics
 * Insights query per request, while metrics, SEARCH and math can share one. So metrics and every
 * expression that uses no Insights query go in one request, and each Insights query gets its own
 * request with the expressions that use it. Metrics such an expression also uses are sent again
 * there without returning data. An expression that uses two or more Insights queries can't run.
 */
export function planMetricDataRequests(queries: readonly MetricDataQuery[]): MetricDataRequestPlan {
  const byId = new Map(queries.map((query) => [query.id, query]));
  const metricIds = queries.filter((query) => !isExpression(query)).map((query) => query.id);
  const references = new Map(
    queries.map((query) => [query.id, referencedIds(query, byId, metricIds)]),
  );

  const insightsUsed = new Map<string, Set<string>>();
  function insightsQueriesOf(id: string, visiting = new Set<string>()): Set<string> {
    const known = insightsUsed.get(id);
    if (known) return known;
    const found = new Set<string>();
    const query = byId.get(id);
    if (query && isInsightsQuery(query)) found.add(id);
    // A cycle is the emulator's error to report; it only needs to end here
    visiting.add(id);
    for (const reference of references.get(id) ?? []) {
      if (visiting.has(reference)) continue;
      insightsQueriesOf(reference, visiting).forEach((insightsId) => found.add(insightsId));
    }
    visiting.delete(id);
    insightsUsed.set(id, found);
    return found;
  }

  const shared: MetricDataQuery[] = [];
  const byInsightsQuery = new Map<string, MetricDataQuery[]>();
  const refused = new Map<string, string>();
  for (const query of queries) {
    const used = [...insightsQueriesOf(query.id)];
    const [insightsId] = used;
    if (used.length > 1) {
      refused.set(query.id, COMBINED_INSIGHTS_MESSAGE);
    } else if (insightsId === undefined) {
      shared.push(query);
    } else {
      byInsightsQuery.set(insightsId, [...(byInsightsQuery.get(insightsId) ?? []), query]);
    }
  }

  function withDependencies(members: readonly MetricDataQuery[]): MetricDataQuery[] {
    const memberIds = new Set(members.map((query) => query.id));
    const needed = new Set<string>();
    const pending = members.flatMap((query) => references.get(query.id) ?? []);
    for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
      if (memberIds.has(id) || needed.has(id)) continue;
      needed.add(id);
      pending.push(...(references.get(id) ?? []));
    }
    return queries.flatMap((query) => {
      if (memberIds.has(query.id)) return [query];
      // Its own series comes from the shared request
      return needed.has(query.id) ? [{ ...query, returnData: false }] : [];
    });
  }

  const requests = [shared, ...[...byInsightsQuery.values()].map(withDependencies)].filter(
    (request) => request.some(returnsData),
  );
  return { requests, refused };
}
