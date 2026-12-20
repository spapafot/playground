/** How a Top N tab ranks contributors: by their log events, or by the sum of a numeric field. */
export type TopNAggregation = 'count' | 'sum';

export interface TopNSettings {
  /** The field whose values are the contributors, for example level or @logStream. */
  contributorField: string;
  aggregation: TopNAggregation;
  /** The numeric field to add up when the aggregation is "sum". */
  sumField: string;
  /** How many contributors to show. */
  limit: string;
}

export const MIN_TOP_N = 1;
export const MAX_TOP_N = 100;
const DEFAULT_TOP_N = 10;

export const DEFAULT_TOP_N_SETTINGS: TopNSettings = {
  contributorField: '@logStream',
  aggregation: 'count',
  sumField: '',
  limit: String(DEFAULT_TOP_N),
};

export const TOP_N_AGGREGATION_OPTIONS: ReadonlyArray<{ value: TopNAggregation; label: string }> = [
  { value: 'count', label: 'Count of log events' },
  { value: 'sum', label: 'Sum of a field' },
];

/** The aggregate's name in the results, which the chart and the table show. */
const COUNT_ALIAS = 'events';
const SUM_ALIAS = 'total';
/** Field names that Logs Insights reads without backticks. */
const PLAIN_FIELD_NAME = /^[A-Za-z_@][\w.@]*$/;

function queryField(field: string): string {
  return PLAIN_FIELD_NAME.test(field) ? field : `\`${field.replaceAll('`', '``')}\``;
}

export type TopNErrors = Partial<Record<'contributorField' | 'sumField' | 'limit', string>>;

export function validateTopN(settings: TopNSettings): TopNErrors {
  const errors: TopNErrors = {};
  if (settings.contributorField.trim() === '') errors.contributorField = 'Enter a field name.';
  if (settings.aggregation === 'sum' && settings.sumField.trim() === '') {
    errors.sumField = 'Enter the field to add up.';
  }
  const limit = Number(settings.limit);
  if (!Number.isInteger(limit) || limit < MIN_TOP_N || limit > MAX_TOP_N) {
    errors.limit = `Enter a whole number from ${MIN_TOP_N} to ${MAX_TOP_N}.`;
  }
  return errors;
}

/**
 * The Logs Insights query behind a Top N tab: the records that have the contributor field,
 * grouped by its values and ranked by their count or sum. Records without the field are left out,
 * since grouped stats would otherwise rank them as a contributor of their own.
 */
export function buildTopNQuery(settings: TopNSettings): string {
  const contributor = queryField(settings.contributorField.trim());
  const [aggregate, alias] =
    settings.aggregation === 'sum'
      ? [`sum(${queryField(settings.sumField.trim())})`, SUM_ALIAS]
      : ['count(*)', COUNT_ALIAS];
  return [
    `filter ispresent(${contributor})`,
    `| stats ${aggregate} as ${alias} by ${contributor}`,
    `| sort ${alias} desc`,
    `| limit ${Number(settings.limit)}`,
  ].join('\n');
}
