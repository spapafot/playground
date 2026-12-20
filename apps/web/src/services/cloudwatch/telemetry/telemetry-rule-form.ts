import { NEVER_EXPIRE_VALUE, retentionToOptionValue } from '../logs/logs-format';
import {
  LOGS_TELEMETRY_TYPE,
  SOURCE_TYPES_BY_RESOURCE_TYPE,
  VPC_RESOURCE_TYPE,
} from './telemetry-labels';
import type { TelemetryRuleSettings } from './telemetry-types';

const MAX_RULE_NAME_LENGTH = 100;
const RULE_NAME_PATTERN = /^[0-9A-Za-z\-_.#/]+$/;
const MAX_LOG_GROUP_PATTERN_LENGTH = 512;
const MAX_SELECTION_CRITERIA_LENGTH = 2048;
const DEFAULT_TRAFFIC_TYPE = 'ALL';
const DEFAULT_AGGREGATION_INTERVAL = '600';

export interface TelemetryRuleFormValues {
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

export type TelemetryRuleFormErrors = Partial<Record<keyof TelemetryRuleFormValues, string>>;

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
};

/** Log sources to choose from: only for log telemetry of a type with several kinds of logs. */
export function availableSourceTypes(values: TelemetryRuleFormValues): readonly string[] {
  if (values.telemetryType !== LOGS_TELEMETRY_TYPE) return [];
  return SOURCE_TYPES_BY_RESOURCE_TYPE[values.resourceType] ?? [];
}

export function hasDestination(values: TelemetryRuleFormValues): boolean {
  return values.telemetryType === LOGS_TELEMETRY_TYPE;
}

export function hasVpcFlowLogSettings(values: TelemetryRuleFormValues): boolean {
  return hasDestination(values) && values.resourceType === VPC_RESOURCE_TYPE;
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
          vpcFlowLogs: hasVpcFlowLogSettings(values)
            ? {
                trafficType: values.trafficType,
                maxAggregationInterval: Number(values.aggregationInterval),
              }
            : null,
        }
      : null,
    selectionCriteria: values.selectionCriteria.trim(),
  };
}

interface ValidationOptions {
  /** Names to refuse: the listed rules and names the API refused as taken. */
  takenNames: readonly string[];
  isCreate: boolean;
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

export function validateRuleForm(
  values: TelemetryRuleFormValues,
  { takenNames, isCreate }: ValidationOptions,
): TelemetryRuleFormErrors {
  const errors: TelemetryRuleFormErrors = {};
  const nameError = isCreate ? validateName(values.name, takenNames) : undefined;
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
