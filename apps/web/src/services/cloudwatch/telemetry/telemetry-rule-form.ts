import { type FieldTexts, keepStored, reapplyFields } from '../../../utils/edited-form';
import { changedFields } from '../../../utils/changed-fields';
import {
  formatRetention,
  NEVER_EXPIRE_VALUE,
  optionValueToRetention,
  retentionToOptionValue,
} from '../logs/logs-format';
import {
  DELIVERY_FIELDS,
  describeDelivery,
  EMPTY_DELIVERY_VALUES,
  hasDestination,
  hasVpcFlowLogSettings,
  toDeliveryFormValues,
  toDeliverySettings,
  toTagFields,
  validateDelivery,
  type DeliveryFormValues,
} from './rule-delivery-form';
import {
  LOGS_TELEMETRY_TYPE,
  RESOURCE_TYPE_LABELS,
  SOURCE_TYPE_LABELS,
  SOURCE_TYPES_BY_RESOURCE_TYPE,
} from './telemetry-labels';
import type { TelemetryRuleEdit, TelemetryRuleSettings } from './telemetry-types';

const MAX_RULE_NAME_LENGTH = 100;
const RULE_NAME_PATTERN = /^[0-9A-Za-z\-_.#/]+$/;
const MAX_LOG_GROUP_PATTERN_LENGTH = 512;
const MAX_SELECTION_CRITERIA_LENGTH = 2048;
const DEFAULT_TRAFFIC_TYPE = 'ALL';
const DEFAULT_AGGREGATION_INTERVAL = '600';

export interface TelemetryRuleFormValues extends DeliveryFormValues {
  name: string;
  resourceType: string;
  telemetryType: string;
  sourceTypes: string[];
  logGroupPattern: string;
  /** A retention option value: the days, or "never". */
  retention: string;
  trafficType: string;
  aggregationInterval: string;
  selectionCriteria: string;
}

/** Messages by field name; list rows use "<field>.<key or index>". */
export type TelemetryRuleFormErrors = Partial<Record<string, string>>;

export const EMPTY_RULE_VALUES: TelemetryRuleFormValues = {
  name: '',
  resourceType: '',
  telemetryType: '',
  sourceTypes: [],
  logGroupPattern: '',
  retention: NEVER_EXPIRE_VALUE,
  trafficType: DEFAULT_TRAFFIC_TYPE,
  aggregationInterval: DEFAULT_AGGREGATION_INTERVAL,
  selectionCriteria: '',
  ...EMPTY_DELIVERY_VALUES,
};

/** Log sources to choose from: only for log telemetry of a type with several kinds of logs. */
export function availableSourceTypes(values: TelemetryRuleFormValues): readonly string[] {
  if (values.telemetryType !== LOGS_TELEMETRY_TYPE) return [];
  return SOURCE_TYPES_BY_RESOURCE_TYPE[values.resourceType] ?? [];
}

export function toRuleFormValues(
  name: string,
  settings: TelemetryRuleSettings,
): TelemetryRuleFormValues {
  const { destination } = settings;
  return {
    name,
    resourceType: settings.resourceType,
    telemetryType: settings.telemetryType,
    sourceTypes: settings.sourceTypes,
    logGroupPattern: destination?.logGroupPattern ?? '',
    retention: retentionToOptionValue(destination?.retentionInDays ?? null),
    trafficType: destination?.vpcFlowLogs?.trafficType || DEFAULT_TRAFFIC_TYPE,
    aggregationInterval: destination?.vpcFlowLogs
      ? String(destination.vpcFlowLogs.maxAggregationInterval)
      : DEFAULT_AGGREGATION_INTERVAL,
    selectionCriteria: settings.selectionCriteria,
    ...toDeliveryFormValues(settings),
  };
}

/** The types, and every setting that only some of them have. */
const TYPE_FIELDS = [
  'resourceType',
  'telemetryType',
  'sourceTypes',
  'logGroupPattern',
  'retention',
  'trafficType',
  'aggregationInterval',
  ...DELIVERY_FIELDS,
] as const satisfies readonly (keyof TelemetryRuleFormValues)[];
/** What a save replaces as one, for rules of the same types. */
const SETTING_GROUPS = [
  ['trafficType', 'aggregationInterval', 'logFormat', 'tagKeys'],
  ['outputFormat', 'fieldDelimiter'],
  [
    'redactUriPath',
    'redactQueryString',
    'redactMethod',
    'redactedHeaders',
    'wafDefaultBehavior',
    'wafFilters',
  ],
] as const satisfies readonly (readonly (keyof TelemetryRuleFormValues)[])[];

function hasSameTypes(first: TelemetryRuleFormValues, second: TelemetryRuleFormValues): boolean {
  return first.resourceType === second.resourceType && first.telemetryType === second.telemetryType;
}

/** The user's changes, put into the rule as somebody else saved it meanwhile. */
export function reapplyRuleEdits(
  opened: TelemetryRuleFormValues,
  current: TelemetryRuleFormValues,
  reopened: TelemetryRuleFormValues,
): TelemetryRuleFormValues {
  const isSameKind = hasSameTypes(opened, current) && hasSameTypes(opened, reopened);
  return reapplyFields(opened, current, reopened, isSameKind ? SETTING_GROUPS : [TYPE_FIELDS]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeTelemetryRule(values: TelemetryRuleFormValues): FieldTexts {
  const isVpc = hasVpcFlowLogSettings(values);
  const sources = availableSourceTypes(values);
  return {
    'Resource type': RESOURCE_TYPE_LABELS[values.resourceType] ?? values.resourceType,
    'Telemetry type': values.telemetryType,
    'Log sources': values.sourceTypes
      .filter((type) => sources.includes(type))
      .map((type) => SOURCE_TYPE_LABELS[type] ?? type)
      .join(', '),
    'Selection criteria': values.selectionCriteria,
    ...(hasDestination(values)
      ? {
          'Log group name': values.logGroupPattern,
          Retention: formatRetention(optionValueToRetention(values.retention)),
        }
      : {}),
    'Traffic type': isVpc ? values.trafficType : '',
    'Maximum aggregation interval': isVpc ? `${values.aggregationInterval} seconds` : '',
    ...describeDelivery(values, values),
  };
}

export function toRuleSettings(values: TelemetryRuleFormValues): TelemetryRuleSettings {
  const sources = availableSourceTypes(values);
  return {
    resourceType: values.resourceType,
    telemetryType: values.telemetryType,
    sourceTypes: values.sourceTypes.filter((type) => sources.includes(type)),
    destination: hasDestination(values)
      ? {
          logGroupPattern: values.logGroupPattern.trim(),
          retentionInDays:
            values.retention === NEVER_EXPIRE_VALUE ? null : Number(values.retention),
          kmsKeyArn: values.kmsKeyArn.trim(),
          vpcFlowLogs: hasVpcFlowLogSettings(values)
            ? {
                trafficType: values.trafficType,
                maxAggregationInterval: Number(values.aggregationInterval),
                logFormat: values.logFormat.trim(),
                tagFields: toTagFields(values),
              }
            : null,
        }
      : null,
    selectionCriteria: values.selectionCriteria.trim(),
    ...toDeliverySettings(values, values),
  };
}

/** The edit to save. `opened` are the values that the `stored` settings filled the form with. */
export function buildRuleEdit(
  values: TelemetryRuleFormValues,
  opened: TelemetryRuleFormValues,
  stored: TelemetryRuleSettings,
): TelemetryRuleEdit {
  return {
    settings: keepStored(stored, toRuleSettings(opened), toRuleSettings(values)),
    loaded: stored,
  };
}

interface ValidationOptions {
  /** Names to refuse: the listed rules and names the API refused as taken. */
  takenNames: readonly string[];
  /** For an edit: the values of the stored rule, which works with them. */
  opened?: TelemetryRuleFormValues;
}

function validateName(name: string, takenNames: readonly string[]): string | undefined {
  if (name === '') return 'Enter a rule name.';
  if (name.length > MAX_RULE_NAME_LENGTH) {
    return `Rule names can be up to ${MAX_RULE_NAME_LENGTH} characters.`;
  }
  if (!RULE_NAME_PATTERN.test(name)) {
    return 'Rule names can contain only letters, numbers and the characters - _ . # /';
  }
  if (takenNames.includes(name)) return 'A rule with this name already exists.';
  return undefined;
}

/** The fields that an error is about, by the part of its name before the ".". */
const SOURCES_OF_ERRORS: Partial<Record<string, readonly (keyof TelemetryRuleFormValues)[]>> = {
  tagKeys: ['tagKeys', 'logFormat'],
  redactedHeaders: ['redactedHeaders', 'redactUriPath', 'redactQueryString', 'redactMethod'],
};

/** What is wrong with the form. A stored value that the user left alone blocks no other change. */
export function validateRuleForm(
  values: TelemetryRuleFormValues,
  options: ValidationOptions,
): TelemetryRuleFormErrors {
  const errors = ruleFormErrors(values, options);
  const { opened } = options;
  if (!opened || !hasSameTypes(opened, values)) return errors;
  const edits = changedFields(opened, values);
  return Object.fromEntries(
    Object.entries(errors).filter(([name]) => {
      const field = name.split('.')[0] ?? name;
      return (SOURCES_OF_ERRORS[field] ?? [field]).some((source) => source in edits);
    }),
  );
}

function ruleFormErrors(
  values: TelemetryRuleFormValues,
  { takenNames, opened }: ValidationOptions,
): TelemetryRuleFormErrors {
  const errors: TelemetryRuleFormErrors = validateDelivery(values, values);
  const nameError = opened ? undefined : validateName(values.name, takenNames);
  if (nameError) errors.name = nameError;
  if (values.resourceType === '') errors.resourceType = 'Choose a resource type.';
  if (values.telemetryType === '') errors.telemetryType = 'Choose a telemetry type.';
  if (values.logGroupPattern.trim().length > MAX_LOG_GROUP_PATTERN_LENGTH) {
    errors.logGroupPattern = `Log group names can be up to ${MAX_LOG_GROUP_PATTERN_LENGTH} characters.`;
  }
  if (values.selectionCriteria.trim().length > MAX_SELECTION_CRITERIA_LENGTH) {
    errors.selectionCriteria = `Selection criteria can be up to ${MAX_SELECTION_CRITERIA_LENGTH} characters.`;
  }
  return errors;
}
