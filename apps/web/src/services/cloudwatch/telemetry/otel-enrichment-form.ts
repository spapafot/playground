import type { MetricSelector } from './telemetry-types';

export interface SelectorRow {
  namespace: string;
  /** Metric names separated by commas; empty for every metric of the namespace. */
  metricNames: string;
}

const MAX_SELECTORS = 100;
const MAX_NAME_LENGTH = 255;

export function toSelectorRows(selectors: readonly MetricSelector[]): SelectorRow[] {
  return selectors.map((selector) => ({
    namespace: selector.namespace,
    metricNames: selector.metricNames.join(', '),
  }));
}

export function toSelectors(rows: readonly SelectorRow[]): MetricSelector[] {
  return rows.map((row) => ({
    namespace: row.namespace.trim(),
    metricNames: row.metricNames
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name !== ''),
  }));
}

/** One message per row with a problem; null when the rows are fine. */
export function validateSelectorRows(rows: readonly SelectorRow[]): (string | null)[] {
  return rows.map((row) => {
    const namespace = row.namespace.trim();
    if (namespace === '') return 'Enter a namespace.';
    if (namespace.startsWith(':')) return 'Namespaces cannot start with a colon.';
    if (namespace.length > MAX_NAME_LENGTH) {
      return `Namespaces can be up to ${MAX_NAME_LENGTH} characters.`;
    }
    return null;
  });
}

export function tooManySelectors(include: readonly SelectorRow[], exclude: readonly SelectorRow[]) {
  return include.length + exclude.length > MAX_SELECTORS
    ? `Add up to ${MAX_SELECTORS} namespace filters in all.`
    : null;
}

export function selectorsText(selectors: readonly MetricSelector[], allText: string): string {
  if (selectors.length === 0) return allText;
  return selectors
    .map((selector) =>
      selector.metricNames.length === 0
        ? selector.namespace
        : `${selector.namespace} (${selector.metricNames.join(', ')})`,
    )
    .join('; ');
}
