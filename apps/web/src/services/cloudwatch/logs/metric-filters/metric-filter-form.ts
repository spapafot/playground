import { type FieldTexts, reapplyFields } from '../../../../utils/edited-form';
import type { MetricFilter, MetricFilterInput } from '../log-group/settings/log-settings-types';

const MAX_NAME_LENGTH = 512;
const MAX_METRIC_PART_LENGTH = 255;
const MAX_FILTER_PATTERN_LENGTH = 1024;
export const MAX_DIMENSIONS = 3;
const FORBIDDEN_IN_FILTER_NAME = /[:*]/;
const FORBIDDEN_IN_METRIC_PART = /[:*$]/;

/** The units PutMetricFilter accepts, in the order the console lists them. */
export const METRIC_UNITS = [
  'Seconds',
  'Microseconds',
  'Milliseconds',
  'Bytes',
  'Kilobytes',
  'Megabytes',
  'Gigabytes',
  'Terabytes',
  'Bits',
  'Kilobits',
  'Megabits',
  'Gigabits',
  'Terabits',
  'Percent',
  'Count',
  'Bytes/Second',
  'Kilobytes/Second',
  'Megabytes/Second',
  'Gigabytes/Second',
  'Terabytes/Second',
  'Bits/Second',
  'Kilobits/Second',
  'Megabits/Second',
  'Gigabits/Second',
  'Terabits/Second',
  'Count/Second',
  'None',
] as const;

export interface DimensionDraft {
  key: string;
  value: string;
}

/** The form's text values; numbers stay text until they are sent. */
export interface MetricFilterDraft {
  filterPattern: string;
  name: string;
  metricNamespace: string;
  metricName: string;
  metricValue: string;
  defaultValue: string;
  unit: string;
  dimensions: DimensionDraft[];
}

export type MetricFilterErrors = Partial<
  Record<
    | 'filterPattern'
    | 'name'
    | 'metricNamespace'
    | 'metricName'
    | 'metricValue'
    | 'defaultValue'
    | 'dimensions',
    string
  >
>;

export function emptyDraft(filterPattern = ''): MetricFilterDraft {
  return {
    filterPattern,
    name: '',
    metricNamespace: '',
    metricName: '',
    metricValue: '',
    defaultValue: '',
    unit: '',
    dimensions: [],
  };
}

export function draftFromFilter(filter: MetricFilter): MetricFilterDraft {
  return {
    filterPattern: filter.filterPattern,
    name: filter.name,
    metricNamespace: filter.metricNamespace,
    metricName: filter.metricName,
    metricValue: filter.metricValue,
    defaultValue: filter.defaultValue === null ? '' : String(filter.defaultValue),
    unit: filter.unit ?? '',
    dimensions: Object.entries(filter.dimensions).map(([key, value]) => ({ key, value })),
  };
}

/** The user's changes, put into the filter as somebody else saved it meanwhile. */
export function reapplyMetricFilterEdits(
  opened: MetricFilterDraft,
  current: MetricFilterDraft,
  reopened: MetricFilterDraft,
): MetricFilterDraft {
  return reapplyFields(opened, current, reopened, [
    // The value and the dimensions name fields of the pattern, and a default value is for a filter
    // without dimensions
    ['filterPattern', 'metricValue', 'defaultValue', 'unit', 'dimensions'],
    ['metricNamespace', 'metricName'],
  ]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeMetricFilter(draft: MetricFilterDraft): FieldTexts {
  return {
    'Filter pattern': draft.filterPattern,
    'Metric namespace': draft.metricNamespace,
    'Metric name': draft.metricName,
    'Metric value': draft.metricValue,
    'Default value': draft.defaultValue,
    Unit: draft.unit,
    Dimensions: draft.dimensions.map(({ key, value }) => `${key} = ${value}`).join(', '),
  };
}

function metricPartError(value: string, label: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return `Enter a ${label}.`;
  if (trimmed.length > MAX_METRIC_PART_LENGTH) {
    return `The ${label} can be up to ${MAX_METRIC_PART_LENGTH} characters.`;
  }
  if (FORBIDDEN_IN_METRIC_PART.test(trimmed)) return `The ${label} cannot contain ":", "*" or "$".`;
  return undefined;
}

export function patternErrors(draft: MetricFilterDraft): MetricFilterErrors {
  return draft.filterPattern.length > MAX_FILTER_PATTERN_LENGTH
    ? { filterPattern: `Filter patterns can be up to ${MAX_FILTER_PATTERN_LENGTH} characters.` }
    : {};
}

function nameError(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter a filter name.';
  if (trimmed.length > MAX_NAME_LENGTH) {
    return `Filter names can be up to ${MAX_NAME_LENGTH} characters.`;
  }
  if (FORBIDDEN_IN_FILTER_NAME.test(trimmed)) return 'Filter names cannot contain ":" or "*".';
  return undefined;
}

function dimensionsError(dimensions: DimensionDraft[]): string | undefined {
  if (dimensions.length > MAX_DIMENSIONS) return `Add up to ${MAX_DIMENSIONS} dimensions.`;
  if (dimensions.some((dimension) => !dimension.key.trim() || !dimension.value.trim())) {
    return 'Enter a name and a value for each dimension.';
  }
  const keys = dimensions.map((dimension) => dimension.key.trim());
  if (new Set(keys).size !== keys.length) return 'Each dimension name can be used once.';
  if (keys.some((key) => FORBIDDEN_IN_METRIC_PART.test(key))) {
    return 'Dimension names cannot contain ":", "*" or "$".';
  }
  return undefined;
}

function defaultValueError(draft: MetricFilterDraft): string | undefined {
  const text = draft.defaultValue.trim();
  if (!text) return undefined;
  if (!Number.isFinite(Number(text))) return 'Enter a number.';
  if (draft.dimensions.length > 0) {
    return 'A metric filter with dimensions cannot have a default value.';
  }
  return undefined;
}

export function metricErrors(draft: MetricFilterDraft): MetricFilterErrors {
  const errors: MetricFilterErrors = {
    name: nameError(draft.name),
    metricNamespace: metricPartError(draft.metricNamespace, 'metric namespace'),
    metricName: metricPartError(draft.metricName, 'metric name'),
    metricValue: draft.metricValue.trim() ? undefined : 'Enter a metric value.',
    defaultValue: defaultValueError(draft),
    dimensions: dimensionsError(draft.dimensions),
  };
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as MetricFilterErrors;
}

export function hasErrors(errors: MetricFilterErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function toMetricFilterInput(
  draft: MetricFilterDraft,
): MetricFilterInput & { name: string } {
  const defaultValue = draft.defaultValue.trim();
  return {
    name: draft.name.trim(),
    filterPattern: draft.filterPattern,
    metricNamespace: draft.metricNamespace.trim(),
    metricName: draft.metricName.trim(),
    metricValue: draft.metricValue.trim(),
    defaultValue: defaultValue ? Number(defaultValue) : null,
    unit: draft.unit || null,
    dimensions: Object.fromEntries(
      draft.dimensions.map((dimension) => [dimension.key.trim(), dimension.value.trim()]),
    ),
  };
}
