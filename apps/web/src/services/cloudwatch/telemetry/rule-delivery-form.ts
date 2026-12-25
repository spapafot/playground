import type { FieldTexts } from '../../../utils/edited-form';
import {
  CLOUDTRAIL_RESOURCE_TYPE,
  LOAD_BALANCER_RESOURCE_TYPE,
  LOG_TYPE_LABELS,
  LOG_TYPES_BY_RESOURCE_TYPE,
  LOGS_TELEMETRY_TYPE,
  METRICS_TELEMETRY_TYPE,
  MSK_RESOURCE_TYPE,
  NO_DESTINATION_RESOURCE_TYPES,
  VPC_RESOURCE_TYPE,
  VPC_TAG_FIELDS,
  WAF_RESOURCE_TYPE,
  type VpcTagFieldDefinition,
} from './telemetry-labels';
import type {
  AdvancedEventSelector,
  TelemetryRuleSettings,
  VpcTagField,
  WafLoggingSettings,
} from './telemetry-types';

const KMS_KEY_ARN_PATTERN = /^arn:aws[a-zA-Z-]*:kms:[a-z0-9-]+:\d{12}:key\/(mrk-)?[a-f0-9-]+$/;
const LOG_FORMAT_FIELD_PATTERN = /^\$\{[a-z0-9-]+\}$/;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_FIELD_DELIMITER_LENGTH = 5;
const MAX_HEADER_NAME_LENGTH = 64;
const MAX_REDACTED_FIELDS = 100;
const WAF_LABEL_PATTERN = /^[0-9A-Za-z_\-:.]+$/;
const MAX_WAF_LABEL_LENGTH = 1024;
const DEFAULT_MSK_MONITORING = 'DEFAULT';
const DEFAULT_FILTER_BEHAVIOR = 'KEEP';
const DEFAULT_FILTER_REQUIREMENT = 'MEETS_ALL';
const FIELD_SELECTOR_KEYS = new Set([
  'Field',
  'Equals',
  'StartsWith',
  'EndsWith',
  'NotEquals',
  'NotStartsWith',
  'NotEndsWith',
]);

export interface WafFilterValues {
  behavior: string;
  requirement: string;
  actions: string[];
  /** Label names separated by commas. */
  labels: string;
}

/** The form's delivery settings, shown for the resource types they apply to. */
export interface DeliveryFormValues {
  kmsKeyArn: string;
  logFormat: string;
  /** The tag key of each EC2 tag field the log format uses, by field ("instance-tag"). */
  tagKeys: Record<string, string>;
  allowFieldUpdates: boolean;
  logTypes: string[];
  /** "", plain or json. */
  outputFormat: string;
  fieldDelimiter: string;
  redactUriPath: boolean;
  redactQueryString: boolean;
  redactMethod: boolean;
  /** Header names separated by commas. */
  redactedHeaders: string;
  wafDefaultBehavior: string;
  wafFilters: WafFilterValues[];
  /** CloudTrail advanced event selectors as JSON; empty for none. */
  cloudTrailSelectors: string;
  mskEnhancedMonitoring: string;
}

/** The resource and telemetry type the delivery settings depend on. */
export interface RuleTypeValues {
  resourceType: string;
  telemetryType: string;
}

export const EMPTY_DELIVERY_VALUES: DeliveryFormValues = {
  kmsKeyArn: '',
  logFormat: '',
  tagKeys: {},
  allowFieldUpdates: false,
  logTypes: [],
  outputFormat: '',
  fieldDelimiter: '',
  redactUriPath: false,
  redactQueryString: false,
  redactMethod: false,
  redactedHeaders: '',
  wafDefaultBehavior: DEFAULT_FILTER_BEHAVIOR,
  wafFilters: [],
  cloudTrailSelectors: '',
  mskEnhancedMonitoring: DEFAULT_MSK_MONITORING,
};

export const DELIVERY_FIELDS = Object.keys(EMPTY_DELIVERY_VALUES) as (keyof DeliveryFormValues)[];

export const EMPTY_WAF_FILTER: WafFilterValues = {
  behavior: DEFAULT_FILTER_BEHAVIOR,
  requirement: DEFAULT_FILTER_REQUIREMENT,
  actions: [],
  labels: '',
};

function isLogRule(values: RuleTypeValues, resourceType: string): boolean {
  return values.telemetryType === LOGS_TELEMETRY_TYPE && values.resourceType === resourceType;
}

export function hasDestination(values: RuleTypeValues): boolean {
  return (
    values.telemetryType === LOGS_TELEMETRY_TYPE &&
    !NO_DESTINATION_RESOURCE_TYPES.includes(values.resourceType)
  );
}

export function hasVpcFlowLogSettings(values: RuleTypeValues): boolean {
  return isLogRule(values, VPC_RESOURCE_TYPE);
}

export function availableLogTypes(values: RuleTypeValues): readonly string[] {
  if (values.telemetryType !== LOGS_TELEMETRY_TYPE) return [];
  return LOG_TYPES_BY_RESOURCE_TYPE[values.resourceType] ?? [];
}

export function hasLoadBalancerSettings(values: RuleTypeValues): boolean {
  return isLogRule(values, LOAD_BALANCER_RESOURCE_TYPE);
}

export function hasWafSettings(values: RuleTypeValues): boolean {
  return isLogRule(values, WAF_RESOURCE_TYPE);
}

export function hasCloudTrailSettings(values: RuleTypeValues): boolean {
  return isLogRule(values, CLOUDTRAIL_RESOURCE_TYPE);
}

export function hasMskSettings(values: RuleTypeValues): boolean {
  return (
    values.telemetryType === METRICS_TELEMETRY_TYPE && values.resourceType === MSK_RESOURCE_TYPE
  );
}

/** The EC2 tag fields the log format names, in the order of VPC_TAG_FIELDS. */
export function usedTagFields(logFormat: string): VpcTagFieldDefinition[] {
  const fields = new Set(logFormat.split(/\s+/));
  return VPC_TAG_FIELDS.filter((definition) => fields.has(`\${${definition.field}}`));
}

function splitList(text: string): string[] {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

function toTagKeys(tagFields: readonly VpcTagField[]): Record<string, string> {
  const keys: Record<string, string> = {};
  for (const definition of VPC_TAG_FIELDS) {
    const field = tagFields.find((entry) => entry.resourceType === definition.resourceType);
    const key = field?.tagKeys[definition.position];
    if (key !== undefined) keys[definition.field] = key;
  }
  return keys;
}

export function toDeliveryFormValues(settings: TelemetryRuleSettings): DeliveryFormValues {
  const vpc = settings.destination?.vpcFlowLogs;
  const waf = settings.wafLogging;
  const loadBalancer = settings.loadBalancerLogging;
  return {
    kmsKeyArn: settings.destination?.kmsKeyArn ?? '',
    logFormat: vpc?.logFormat ?? '',
    tagKeys: toTagKeys(vpc?.tagFields ?? []),
    allowFieldUpdates: settings.allowFieldUpdates,
    logTypes: settings.logTypes,
    outputFormat: loadBalancer?.outputFormat ?? '',
    fieldDelimiter: loadBalancer?.fieldDelimiter ?? '',
    redactUriPath: waf?.redactedFields.uriPath ?? false,
    redactQueryString: waf?.redactedFields.queryString ?? false,
    redactMethod: waf?.redactedFields.method ?? false,
    redactedHeaders: (waf?.redactedFields.headers ?? []).join(', '),
    wafDefaultBehavior: waf?.loggingFilter?.defaultBehavior ?? DEFAULT_FILTER_BEHAVIOR,
    wafFilters: (waf?.loggingFilter?.filters ?? []).map((filter) => ({
      behavior: filter.behavior,
      requirement: filter.requirement,
      actions: filter.actions,
      labels: filter.labels.join(', '),
    })),
    cloudTrailSelectors: settings.cloudTrailEventSelectors
      ? JSON.stringify(settings.cloudTrailEventSelectors, null, 2)
      : '',
    mskEnhancedMonitoring: settings.mskEnhancedMonitoring ?? DEFAULT_MSK_MONITORING,
  };
}

/** The tag field specifications for the tag fields the log format uses. */
export function toTagFields(values: DeliveryFormValues): VpcTagField[] {
  const fields: VpcTagField[] = [];
  for (const definition of usedTagFields(values.logFormat)) {
    const key = (values.tagKeys[definition.field] ?? '').trim();
    const entry = fields.find((field) => field.resourceType === definition.resourceType);
    if (entry) entry.tagKeys.push(key);
    else fields.push({ resourceType: definition.resourceType, tagKeys: [key] });
  }
  return fields;
}

function toWafLogging(values: DeliveryFormValues): WafLoggingSettings | null {
  const headers = splitList(values.redactedHeaders);
  const filters = values.wafFilters.map((filter) => ({
    behavior: filter.behavior,
    requirement: filter.requirement,
    actions: filter.actions,
    labels: splitList(filter.labels),
  }));
  const hasRedaction =
    values.redactUriPath || values.redactQueryString || values.redactMethod || headers.length > 0;
  if (!hasRedaction && filters.length === 0) return null;
  return {
    redactedFields: {
      uriPath: values.redactUriPath,
      queryString: values.redactQueryString,
      method: values.redactMethod,
      headers,
    },
    loggingFilter:
      filters.length > 0 ? { defaultBehavior: values.wafDefaultBehavior, filters } : null,
  };
}

type DeliverySettings = Pick<
  TelemetryRuleSettings,
  | 'allowFieldUpdates'
  | 'logTypes'
  | 'loadBalancerLogging'
  | 'wafLogging'
  | 'cloudTrailEventSelectors'
  | 'mskEnhancedMonitoring'
>;

/** The delivery settings that apply to the rule's types; the others are cleared. */
export function toDeliverySettings(
  types: RuleTypeValues,
  values: DeliveryFormValues,
): DeliverySettings {
  const logTypes = availableLogTypes(types);
  const loadBalancer = hasLoadBalancerSettings(types);
  const isPlainText = values.outputFormat !== 'json';
  const selectors = values.cloudTrailSelectors.trim();
  return {
    allowFieldUpdates: hasVpcFlowLogSettings(types) && values.allowFieldUpdates,
    logTypes: values.logTypes.filter((type) => logTypes.includes(type)),
    loadBalancerLogging:
      loadBalancer && (values.outputFormat !== '' || values.fieldDelimiter !== '')
        ? {
            outputFormat: values.outputFormat === '' ? null : values.outputFormat,
            fieldDelimiter: isPlainText ? values.fieldDelimiter : '',
          }
        : null,
    wafLogging: hasWafSettings(types) ? toWafLogging(values) : null,
    cloudTrailEventSelectors:
      hasCloudTrailSettings(types) && selectors !== ''
        ? (JSON.parse(selectors) as AdvancedEventSelector[])
        : null,
    mskEnhancedMonitoring: hasMskSettings(types) ? values.mskEnhancedMonitoring : null,
  };
}

function describeRedactedFields(values: DeliveryFormValues): string {
  return [
    values.redactUriPath && 'URI path',
    values.redactQueryString && 'Query string',
    values.redactMethod && 'HTTP method',
  ]
    .filter(Boolean)
    .join(', ');
}

/** What the fields for the types of the rule say. */
export function describeDelivery(types: RuleTypeValues, values: DeliveryFormValues): FieldTexts {
  const logTypes = availableLogTypes(types);
  const texts: Record<string, string> = {};
  if (logTypes.length > 0) {
    texts['Log types'] = values.logTypes
      .filter((type) => logTypes.includes(type))
      .map((type) => LOG_TYPE_LABELS[type] ?? type)
      .join(', ');
  }
  if (hasDestination(types)) texts['KMS key ARN'] = values.kmsKeyArn;
  if (hasVpcFlowLogSettings(types)) {
    texts['Log format'] = values.logFormat;
    for (const { field, label } of usedTagFields(values.logFormat)) {
      texts[`${label} key`] = values.tagKeys[field] ?? '';
    }
    texts['Configuration updates'] = values.allowFieldUpdates ? 'Allowed' : 'Not allowed';
  }
  if (hasLoadBalancerSettings(types)) {
    texts['Output format'] = values.outputFormat;
    texts['Field delimiter'] = values.fieldDelimiter;
  }
  if (hasWafSettings(types)) {
    texts['Redacted fields'] = describeRedactedFields(values);
    texts['Redacted headers'] = values.redactedHeaders;
    texts.Filters = values.wafFilters
      .map(({ behavior, requirement, actions, labels }) =>
        [behavior, requirement, actions.join(', '), labels].filter(Boolean).join(' '),
      )
      .join('; ');
    texts['Default behavior'] = values.wafFilters.length > 0 ? values.wafDefaultBehavior : '';
  }
  if (hasCloudTrailSettings(types)) texts['Advanced event selectors'] = values.cloudTrailSelectors;
  if (hasMskSettings(types)) texts['Enhanced monitoring level'] = values.mskEnhancedMonitoring;
  return texts;
}

export type DeliveryFormErrors = Partial<Record<string, string>>;

function isStringList(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function fieldSelectorError(selector: unknown): string | undefined {
  if (typeof selector !== 'object' || selector === null || Array.isArray(selector)) {
    return 'Each field selector is an object with a Field and its values.';
  }
  const entries = Object.entries(selector);
  const field = (selector as { Field?: unknown }).Field;
  if (typeof field !== 'string' || field.trim() === '') return 'Each field selector needs a Field.';
  if (entries.some(([key]) => !FIELD_SELECTOR_KEYS.has(key))) {
    return 'Field selectors can have only Field, Equals, StartsWith, EndsWith, NotEquals, NotStartsWith and NotEndsWith.';
  }
  if (entries.some(([key, value]) => key !== 'Field' && !isStringList(value))) {
    return 'The values of a field selector are lists of text, such as ["Management"].';
  }
  return undefined;
}

/** A plain message for CloudTrail event selectors the API would refuse. */
export function validateEventSelectors(text: string): string | undefined {
  if (text.trim() === '') return undefined;
  let selectors: unknown;
  try {
    selectors = JSON.parse(text);
  } catch {
    return 'Enter the event selectors as valid JSON.';
  }
  if (!Array.isArray(selectors) || selectors.length === 0) {
    return 'Enter a list of event selectors, such as [{ "FieldSelectors": [...] }].';
  }
  for (const selector of selectors) {
    if (typeof selector !== 'object' || selector === null || Array.isArray(selector)) {
      return 'Each event selector is an object with FieldSelectors and an optional Name.';
    }
    const {
      Name: name,
      FieldSelectors: fieldSelectors,
      ...others
    } = selector as Record<string, unknown>;
    if (Object.keys(others).length > 0) {
      return 'Event selectors can have only a Name and FieldSelectors.';
    }
    if (name !== undefined && typeof name !== 'string') return 'An event selector name is text.';
    if (!Array.isArray(fieldSelectors) || fieldSelectors.length === 0) {
      return 'Each event selector needs at least one field selector.';
    }
    const error = fieldSelectors.map(fieldSelectorError).find((message) => message !== undefined);
    if (error) return error;
  }
  return undefined;
}

function validateLogFormat(logFormat: string): string | undefined {
  const fields = logFormat.trim().split(/\s+/).filter(Boolean);
  if (fields.some((field) => !LOG_FORMAT_FIELD_PATTERN.test(field))) {
    return 'Enter the log format as fields such as ${srcaddr}, separated by spaces.';
  }
  const used = usedTagFields(logFormat);
  const second = used.find(
    (definition) =>
      definition.position === 1 &&
      !used.some((first) => first.resourceType === definition.resourceType && first.position === 0),
  );
  if (second) {
    return `The log format uses \${${second.field}}, so it needs \${${second.field.replace('-2', '')}} too.`;
  }
  return undefined;
}

function validateTagKeys(values: DeliveryFormValues, errors: DeliveryFormErrors): void {
  for (const definition of usedTagFields(values.logFormat)) {
    const key = (values.tagKeys[definition.field] ?? '').trim();
    const errorKey = `tagKeys.${definition.field}`;
    if (key === '') errors[errorKey] = 'Enter a tag key.';
    else if (key.length > MAX_TAG_KEY_LENGTH) {
      errors[errorKey] = `Tag keys can be up to ${MAX_TAG_KEY_LENGTH} characters.`;
    } else if (definition.position === 1) {
      const firstField = definition.field.replace('-2', '');
      if ((values.tagKeys[firstField] ?? '').trim() === key) {
        errors[errorKey] = `Enter a different key than for \${${firstField}}.`;
      }
    }
  }
}

function validateWaf(values: DeliveryFormValues, errors: DeliveryFormErrors): void {
  const headers = splitList(values.redactedHeaders);
  const redactedCount =
    [values.redactUriPath, values.redactQueryString, values.redactMethod].filter(Boolean).length +
    headers.length;
  if (headers.some((header) => header.length > MAX_HEADER_NAME_LENGTH)) {
    errors.redactedHeaders = `Header names can be up to ${MAX_HEADER_NAME_LENGTH} characters.`;
  } else if (redactedCount > MAX_REDACTED_FIELDS) {
    errors.redactedHeaders = `Redact up to ${MAX_REDACTED_FIELDS} fields.`;
  }
  values.wafFilters.forEach((filter, index) => {
    const labels = splitList(filter.labels);
    const errorKey = `wafFilters.${index}`;
    if (filter.actions.length === 0 && labels.length === 0) {
      errors[errorKey] = 'Choose a rule action or enter a label.';
    } else if (labels.some((label) => label.length > MAX_WAF_LABEL_LENGTH)) {
      errors[errorKey] = `Labels can be up to ${MAX_WAF_LABEL_LENGTH} characters.`;
    } else if (labels.some((label) => !WAF_LABEL_PATTERN.test(label))) {
      errors[errorKey] = 'Labels can contain only letters, numbers and the characters _ - : .';
    }
  });
}

/** Plain messages for the delivery settings that apply to the rule's types. */
export function validateDelivery(
  types: RuleTypeValues,
  values: DeliveryFormValues,
): DeliveryFormErrors {
  const errors: DeliveryFormErrors = {};
  const kmsKeyArn = values.kmsKeyArn.trim();
  if (hasDestination(types) && kmsKeyArn !== '' && !KMS_KEY_ARN_PATTERN.test(kmsKeyArn)) {
    errors.kmsKeyArn =
      'Enter the ARN of a KMS key, such as arn:aws:kms:us-east-1:111122223333:key/<key id>.';
  }
  if (hasVpcFlowLogSettings(types)) {
    const logFormatError = validateLogFormat(values.logFormat);
    if (logFormatError) errors.logFormat = logFormatError;
    else validateTagKeys(values, errors);
  }
  if (hasLoadBalancerSettings(types) && values.fieldDelimiter.length > MAX_FIELD_DELIMITER_LENGTH) {
    errors.fieldDelimiter = `Field delimiters can be up to ${MAX_FIELD_DELIMITER_LENGTH} characters.`;
  }
  if (hasWafSettings(types)) validateWaf(values, errors);
  if (hasCloudTrailSettings(types)) {
    const selectorsError = validateEventSelectors(values.cloudTrailSelectors);
    if (selectorsError) errors.cloudTrailSelectors = selectorsError;
  }
  return errors;
}
