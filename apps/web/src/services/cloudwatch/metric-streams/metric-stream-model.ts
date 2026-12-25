import { serviceRoleError, type ServiceRoleChoice } from '../../../components/service-role';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import { describeServiceRole } from '../describe-service-role';
import { toTagMap, validateTags, type TagDraft } from '../../../utils/tags';
import type {
  CreateMetricStreamInput,
  MetricStreamDetail,
  MetricStreamFilterMode,
  MetricStreamOutputFormat,
  MetricStreamSettings,
} from './metric-streams-types';

const MAX_NAME_LENGTH = 255;
/** The console's rule for stream names: letters, numbers, hyphens and underscores. */
const STREAM_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const FIREHOSE_ARN_PATTERN = /^arn:aws[a-z-]*:firehose:[a-z0-9-]+:\d{12}:deliverystream\/.+$/;
/**
 * Extended statistics a stream can add: percentiles, trimmed and winsorized statistics, percentile
 * ranks and the interquartile mean. The basic statistics are always streamed.
 */
const EXTENDED_STATISTIC_PATTERN = /^(iqm|(p|tm|tc|ts|wm|pr)\(?[\d.:%]+\)?)$/i;
const MAX_STATISTICS = 20;
const LIST_SEPARATOR = ',';

/** The role a new metric stream is given, as the console names it. */
export const METRIC_STREAMS_PRINCIPAL = 'streams.metrics.cloudwatch.amazonaws.com';
export const METRIC_STREAM_ROLE_PREFIX = 'MetricStreams-FirehosePutRecords';
/** The code the API answers (with a 400) for a new role whose name another role has. */
export const ROLE_NAME_TAKEN_CODE = 'RoleNameTakenException';

export const OUTPUT_FORMAT_OPTIONS: readonly { value: MetricStreamOutputFormat; label: string }[] =
  [
    { value: 'json', label: 'JSON' },
    { value: 'opentelemetry1.0', label: 'OpenTelemetry 1.0' },
    { value: 'opentelemetry0.7', label: 'OpenTelemetry 0.7' },
  ];

export function outputFormatLabel(format: string): string {
  return OUTPUT_FORMAT_OPTIONS.find((option) => option.value === format)?.label ?? format;
}

/** A namespace filter row; metric names are typed as a comma-separated list. */
export interface NamespaceFilterDraft {
  namespace: string;
  metricNames: string;
}

/** An additional statistics row; statistics are typed as a comma-separated list. */
export interface StatisticsDraft {
  namespace: string;
  metricName: string;
  statistics: string;
}

export interface MetricStreamFormValues {
  name: string;
  firehoseArn: string;
  role: ServiceRoleChoice;
  outputFormat: MetricStreamOutputFormat;
  filterMode: MetricStreamFilterMode;
  filters: NamespaceFilterDraft[];
  additionalStatistics: StatisticsDraft[];
  tags: TagDraft[];
}

export interface StatisticsRowErrors {
  namespace?: string;
  metricName?: string;
  statistics?: string;
}

export interface MetricStreamFormErrors {
  name?: string;
  firehoseArn?: string;
  role?: string;
  /** "Choose at least one namespace" for an empty include or exclude list. */
  filters?: string;
  filterRows?: Record<number, string>;
  statisticRows?: Record<number, StatisticsRowErrors>;
  tags?: Array<string | null>;
}

/** What the API refused, kept so the field shows it until the value changes. */
export interface RefusedValues {
  names: readonly string[];
  roleNames: readonly string[];
}

export function createMetricStreamValues(roleName: string): MetricStreamFormValues {
  return {
    name: '',
    firehoseArn: '',
    role: { mode: 'new', roleName },
    outputFormat: 'json',
    filterMode: 'all',
    filters: [],
    additionalStatistics: [],
    tags: [],
  };
}

/** The edit form: the stream's settings with its role chosen as an existing role. */
export function toMetricStreamValues(stream: MetricStreamDetail): MetricStreamFormValues {
  return {
    name: stream.name,
    firehoseArn: stream.firehoseArn,
    role: { mode: 'existing', roleArn: stream.roleArn || null },
    outputFormat: isOutputFormat(stream.outputFormat) ? stream.outputFormat : 'json',
    filterMode: stream.filterMode,
    filters: stream.filters.map((filter) => ({
      namespace: filter.namespace,
      metricNames: filter.metricNames.join(`${LIST_SEPARATOR} `),
    })),
    additionalStatistics: stream.additionalStatistics.map((entry) => ({
      namespace: entry.namespace,
      metricName: entry.metricName,
      statistics: entry.statistics.join(`${LIST_SEPARATOR} `),
    })),
    tags: [],
  };
}

function isOutputFormat(value: string): value is MetricStreamOutputFormat {
  return OUTPUT_FORMAT_OPTIONS.some((option) => option.value === value);
}

export function splitList(text: string): string[] {
  return text
    .split(LIST_SEPARATOR)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function validateName(name: string, existingNames: readonly string[]): string | undefined {
  if (!name) return 'Enter a metric stream name.';
  if (name.length > MAX_NAME_LENGTH) {
    return `The name can have up to ${MAX_NAME_LENGTH} characters.`;
  }
  if (!STREAM_NAME_PATTERN.test(name)) {
    return 'The name can contain only letters, numbers, hyphens (-) and underscores (_).';
  }
  return existingNames.includes(name)
    ? 'A metric stream with this name already exists.'
    : undefined;
}

function validateFirehoseArn(arn: string): string | undefined {
  if (!arn.trim()) return 'Enter the ARN of a Firehose stream.';
  return FIREHOSE_ARN_PATTERN.test(arn.trim())
    ? undefined
    : 'Enter a Firehose stream ARN, such as arn:aws:firehose:us-east-1:<account id>:deliverystream/<name>.';
}

function validateRole(role: ServiceRoleChoice, refusedRoleNames: readonly string[]): string | null {
  if (role.mode === 'new' && refusedRoleNames.includes(role.roleName)) {
    return 'A role with this name already exists. Enter another name or use the existing role.';
  }
  return serviceRoleError(role);
}

function validateFilterRows(filters: readonly NamespaceFilterDraft[]): Record<number, string> {
  const errors: Record<number, string> = {};
  filters.forEach((filter, index) => {
    const namespace = filter.namespace.trim();
    if (!namespace) {
      errors[index] = 'Enter a namespace.';
    } else if (namespace.length > MAX_NAME_LENGTH) {
      errors[index] = `Namespaces can have up to ${MAX_NAME_LENGTH} characters.`;
    } else if (filters.slice(0, index).some((other) => other.namespace.trim() === namespace)) {
      errors[index] = 'This namespace is already listed.';
    } else if (splitList(filter.metricNames).some((name) => name.length > MAX_NAME_LENGTH)) {
      errors[index] = `Metric names can have up to ${MAX_NAME_LENGTH} characters.`;
    }
  });
  return errors;
}

function validateStatisticsRow(row: StatisticsDraft): StatisticsRowErrors {
  const errors: StatisticsRowErrors = {};
  if (!row.namespace.trim()) errors.namespace = 'Enter a namespace.';
  if (!row.metricName.trim()) errors.metricName = 'Enter a metric name.';
  const statistics = splitList(row.statistics);
  if (statistics.length === 0) {
    errors.statistics = 'Enter at least one statistic.';
  } else if (statistics.length > MAX_STATISTICS) {
    errors.statistics = `Enter up to ${MAX_STATISTICS} statistics.`;
  } else if (!statistics.every((statistic) => EXTENDED_STATISTIC_PATTERN.test(statistic))) {
    errors.statistics =
      'Enter percentiles or other extended statistics, such as p99, TM(10%:90%) or IQM. The basic statistics are always streamed.';
  }
  return errors;
}

/** The form's errors; an empty object when it can be sent. */
export function validateMetricStream(
  values: MetricStreamFormValues,
  options: { isCreate: boolean; existingNames: readonly string[]; refused: RefusedValues },
): MetricStreamFormErrors {
  const errors: MetricStreamFormErrors = {};
  if (options.isCreate) {
    const nameError = validateName(values.name, [
      ...options.existingNames,
      ...options.refused.names,
    ]);
    if (nameError) errors.name = nameError;
    const tagErrors = validateTags(values.tags);
    if (tagErrors.some((message) => message !== null)) errors.tags = tagErrors;
  }
  const firehoseError = validateFirehoseArn(values.firehoseArn);
  if (firehoseError) errors.firehoseArn = firehoseError;
  const roleError = validateRole(values.role, options.refused.roleNames);
  if (roleError) errors.role = roleError;
  if (values.filterMode !== 'all') {
    if (values.filters.length === 0) errors.filters = 'Add at least one namespace.';
    const filterRows = validateFilterRows(values.filters);
    if (Object.keys(filterRows).length > 0) errors.filterRows = filterRows;
  }
  const statisticRows: Record<number, StatisticsRowErrors> = {};
  values.additionalStatistics.forEach((row, index) => {
    const rowErrors = validateStatisticsRow(row);
    if (Object.keys(rowErrors).length > 0) statisticRows[index] = rowErrors;
  });
  if (Object.keys(statisticRows).length > 0) errors.statisticRows = statisticRows;
  return errors;
}

export function hasErrors(errors: MetricStreamFormErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** The user's changes, put into the stream as somebody else saved it meanwhile. */
export function reapplyMetricStreamEdits(
  opened: MetricStreamFormValues,
  current: MetricStreamFormValues,
  reopened: MetricStreamFormValues,
): MetricStreamFormValues {
  return reapplyFields(opened, current, reopened, [
    // The role is the one that may write to the Firehose stream
    ['firehoseArn', 'role'],
    ['filterMode', 'filters'],
    // Some statistics are only for the OpenTelemetry formats
    ['outputFormat', 'additionalStatistics'],
  ]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeMetricStream(values: MetricStreamFormValues): FieldTexts {
  const filters = values.filters
    .map(({ namespace, metricNames }) => (metricNames ? `${namespace}: ${metricNames}` : namespace))
    .join('; ');
  return {
    'Firehose stream ARN': values.firehoseArn,
    'Service role': describeServiceRole(values.role),
    'Output format': values.outputFormat,
    'Metrics to stream':
      values.filterMode === 'all' ? 'All metrics' : `${values.filterMode} ${filters}`,
    'Additional statistics': values.additionalStatistics
      .map(({ namespace, metricName, statistics }) => `${namespace} ${metricName}: ${statistics}`)
      .join('; '),
  };
}

export function toMetricStreamSettings(values: MetricStreamFormValues): MetricStreamSettings {
  return {
    firehoseArn: values.firehoseArn.trim(),
    role:
      values.role.mode === 'new'
        ? { newRoleName: values.role.roleName }
        : { roleArn: values.role.roleArn ?? '' },
    outputFormat: values.outputFormat,
    filterMode: values.filterMode,
    filters:
      values.filterMode === 'all'
        ? []
        : values.filters.map((filter) => ({
            namespace: filter.namespace.trim(),
            metricNames: splitList(filter.metricNames),
          })),
    additionalStatistics: values.additionalStatistics.map((row) => ({
      namespace: row.namespace.trim(),
      metricName: row.metricName.trim(),
      statistics: splitList(row.statistics),
    })),
  };
}

export function toCreateMetricStreamInput(values: MetricStreamFormValues): CreateMetricStreamInput {
  const tags = toTagMap(values.tags);
  return {
    ...toMetricStreamSettings(values),
    name: values.name,
    ...(Object.keys(tags).length > 0 ? { tags } : {}),
  };
}

/** "lc-metrics" from a Firehose stream ARN; the ARN itself when it has no name part. */
export function firehoseStreamName(arn: string): string {
  const marker = ':deliverystream/';
  const index = arn.indexOf(marker);
  return index === -1 ? arn : arn.slice(index + marker.length);
}
