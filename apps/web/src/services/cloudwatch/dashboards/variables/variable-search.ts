import type { MetricSummary } from '../../metrics/metrics-types';

/**
 * A variable's metric search, such as `{AWS/Lambda,FunctionName} MetricName="Duration"`: an
 * optional schema (namespace and exact dimension names), then terms.
 */
export interface VariableSearch {
  namespace: string | null;
  /** Null without a schema: any set of dimensions matches. */
  dimensionNames: string[] | null;
  /** `Name="value"` terms: MetricName or a dimension must equal the value. */
  exactTerms: { name: string; value: string }[];
  /** Other words: part of the metric name or of a dimension value. */
  words: string[];
}

const SCHEMA_PATTERN = /^\s*\{([^}]*)\}/;
const TERM_PATTERN = /([A-Za-z0-9_.:/-]+)\s*=\s*("([^"]*)"|[^\s"]+)|"([^"]*)"|(\S+)/g;

function unquote(text: string): string {
  const trimmed = text.trim();
  return trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed.slice(1, -1) : trimmed;
}

export function parseVariableSearch(search: string): VariableSearch | null {
  const schema = SCHEMA_PATTERN.exec(search);
  const parts = schema ? (schema[1] ?? '').split(',').map(unquote) : [];
  if (schema && (parts[0] ?? '') === '') return null;
  const rest = schema ? search.slice(schema[0].length) : search;
  const exactTerms: VariableSearch['exactTerms'] = [];
  const words: string[] = [];
  for (const match of rest.matchAll(TERM_PATTERN)) {
    const [, name, rawValue, quotedValue, quotedWord, word] = match;
    if (name !== undefined && rawValue !== undefined) {
      exactTerms.push({ name, value: quotedValue ?? rawValue });
    } else {
      const text = quotedWord ?? word ?? '';
      if (text !== '') words.push(text.toLowerCase());
    }
  }
  if (!schema && exactTerms.length === 0 && words.length === 0) return null;
  return {
    namespace: schema ? (parts[0] ?? null) : null,
    dimensionNames: schema ? parts.slice(1).filter((part) => part !== '') : null,
    exactTerms,
    words,
  };
}

function matchesSearch(metric: MetricSummary, search: VariableSearch): boolean {
  if (search.namespace !== null && metric.namespace !== search.namespace) return false;
  if (search.dimensionNames !== null) {
    const names = metric.dimensions.map((dimension) => dimension.name).sort();
    const wanted = [...search.dimensionNames].sort();
    if (names.length !== wanted.length || names.some((name, index) => name !== wanted[index])) {
      return false;
    }
  }
  const exact = search.exactTerms.every(({ name, value }) =>
    name === 'MetricName'
      ? metric.metricName === value
      : metric.dimensions.some((dimension) => dimension.name === name && dimension.value === value),
  );
  const texts = [metric.metricName, ...metric.dimensions.map((dimension) => dimension.value)].map(
    (text) => text.toLowerCase(),
  );
  return exact && search.words.every((word) => texts.some((text) => text.includes(word)));
}

/** The values of one dimension among the metrics the search finds, sorted as CloudWatch does. */
export function findVariableValues(
  search: VariableSearch,
  populateFrom: string,
  metrics: readonly MetricSummary[],
): string[] {
  const values = new Set<string>();
  for (const metric of metrics) {
    if (!matchesSearch(metric, search)) continue;
    for (const dimension of metric.dimensions) {
      if (dimension.name === populateFrom) values.add(dimension.value);
    }
  }
  return [...values].sort((first, second) => first.localeCompare(second));
}

/** The dimension names a search can populate values from. */
export function searchDimensionNames(
  search: VariableSearch,
  metrics: readonly MetricSummary[],
): string[] {
  if (search.dimensionNames !== null) return search.dimensionNames;
  const names = new Set<string>();
  for (const metric of metrics) {
    if (!matchesSearch(metric, search)) continue;
    for (const dimension of metric.dimensions) names.add(dimension.name);
  }
  return [...names].sort((first, second) => first.localeCompare(second));
}
