import { readMetricWidget, type MetricRow, type MetricView } from '../metric-widget';
import type { ExpressionDraft, MetricWidgetDraft } from '../widget-builders';
import type { JsonObject } from '../json-values';

/** GetMetricData ids start with a lowercase letter. */
const QUERY_ID_PATTERN = /^[a-z][a-zA-Z0-9_]*$/;
const DEFAULT_GAUGE_RANGE = { min: 0, max: 100 };

export const METRIC_VIEW_LABELS: Readonly<Record<MetricView, string>> = {
  line: 'Line',
  number: 'Number',
  gauge: 'Gauge',
  stacked: 'Stacked area',
  bar: 'Bar',
  pie: 'Pie',
  table: 'Table',
};

export function emptyMetricDraft(view: MetricView): MetricWidgetDraft {
  return {
    title: '',
    view,
    rows: [],
    expressions: [],
    gaugeRange: view === 'gauge' ? DEFAULT_GAUGE_RANGE : null,
  };
}

/** The editor's draft of a stored metric widget. */
export function metricDraftFromProperties(properties: JsonObject): MetricWidgetDraft {
  const settings = readMetricWidget(properties);
  return {
    title: typeof properties.title === 'string' ? properties.title : '',
    view: settings.view,
    rows: settings.rows.filter((row): row is MetricRow => row.kind === 'metric'),
    expressions: settings.rows.flatMap((row) =>
      row.kind === 'expression'
        ? [{ id: row.id, expression: row.expression, label: row.label ?? '' }]
        : [],
    ),
    gaugeRange: settings.gaugeRange ?? (settings.view === 'gauge' ? DEFAULT_GAUGE_RANGE : null),
  };
}

export function nextExpressionId(draft: Pick<MetricWidgetDraft, 'rows' | 'expressions'>): string {
  const taken = new Set([
    ...draft.rows.map((row) => row.id),
    ...draft.expressions.map((expression) => expression.id),
  ]);
  let number = 1;
  while (taken.has(`e${number}`)) number += 1;
  return `e${number}`;
}

export interface ExpressionErrors {
  id?: string;
  expression?: string;
}

export interface MetricDraftErrors {
  form?: string;
  expressions: ExpressionErrors[];
  gauge?: string;
}

function expressionErrors(
  expression: ExpressionDraft,
  index: number,
  expressions: readonly ExpressionDraft[],
  metricIds: ReadonlySet<string>,
): ExpressionErrors {
  const errors: ExpressionErrors = {};
  if (!QUERY_ID_PATTERN.test(expression.id)) {
    errors.id = 'Start with a lowercase letter; use letters, numbers and underscores.';
  } else if (
    metricIds.has(expression.id) ||
    expressions.some((other, otherIndex) => otherIndex !== index && other.id === expression.id)
  ) {
    errors.id = 'Another row uses this id.';
  }
  if (!expression.expression.trim()) errors.expression = 'Enter an expression.';
  return errors;
}

export function validateMetricDraft(draft: MetricWidgetDraft): MetricDraftErrors {
  const metricIds = new Set(draft.rows.map((row) => row.id));
  const errors: MetricDraftErrors = {
    expressions: draft.expressions.map((expression, index, expressions) =>
      expressionErrors(expression, index, expressions, metricIds),
    ),
  };
  if (draft.rows.length === 0 && draft.expressions.length === 0) {
    errors.form = 'Choose at least one metric or add an expression.';
  } else if (!draft.rows.some((row) => row.visible) && draft.expressions.length === 0) {
    errors.form = 'Show at least one metric.';
  }
  const range = draft.gaugeRange;
  if (draft.view === 'gauge') {
    if (!range || !Number.isFinite(range.min) || !Number.isFinite(range.max)) {
      errors.gauge = 'Enter a number for the minimum and the maximum.';
    } else if (range.min >= range.max) {
      errors.gauge = 'The maximum must be greater than the minimum.';
    }
  }
  return errors;
}

export function hasDraftErrors(errors: MetricDraftErrors): boolean {
  return (
    errors.form !== undefined ||
    errors.gauge !== undefined ||
    errors.expressions.some((item) => item.id !== undefined || item.expression !== undefined)
  );
}
