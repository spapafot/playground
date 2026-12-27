import { changedFields, isSameValue } from '../../../utils/changed-fields';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import {
  describeServiceRole,
  type ServiceRoleChoice,
  serviceRoleError,
  type WithOptionalRole,
  type WithRole,
} from '../components/service-role';
import { errorsOfEdits, storedStates } from '../components/stored-values';
import { parseLines } from '../identity-memory/identity-memory-format';
import { FILTER_OPERATOR_LABELS } from './evaluations-format';
import type {
  CreateEvaluationConfigurationInput,
  EvaluationConfiguration,
  EvaluationFilter,
  EvaluationSettings,
  FilterOperator,
  UpdateEvaluationConfigurationInput,
} from './evaluations-types';

// The emulator's rules (docs/screens/agentcore-evaluations.md "Emulator behaviour")
const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const LOG_GROUP_PATTERN = /^[.\-_/#A-Za-z0-9]+$/;
const NUMBER_PATTERN = /^-?[0-9]+(\.[0-9]+)?$/;
const WHOLE_NUMBER_PATTERN = /^[1-9][0-9]*$/;
const MAX_DESCRIPTION_LENGTH = 200;
const MIN_SAMPLING_PERCENTAGE = 0.01;
const MAX_SAMPLING_PERCENTAGE = 100;
const MAX_SESSION_TIMEOUT_MINUTES = 1440;
const MAX_EVALUATORS = 10;
const DESCRIPTION_REMOVED = 'The service cannot remove a description. Enter another one.';
export const MAX_FILTERS = 5;

export const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreEvaluationRole';
export const EVALUATORS_CONSTRAINT = `Choose 1 to ${MAX_EVALUATORS} evaluators.`;

/** The service takes the names of log groups or prefixes of them, not both. */
export type LogGroupChoice = 'NAMES' | 'PREFIXES';
export type FilterValueType = 'TEXT' | 'NUMBER' | 'BOOLEAN';

export interface FilterRow {
  key: string;
  operator: FilterOperator;
  valueType: FilterValueType;
  value: string;
}

export interface ConfigurationFormValues {
  name: string;
  description: string;
  serviceName: string;
  logGroupChoice: LogGroupChoice;
  /** One per line. */
  logGroups: string;
  evaluatorIds: string[];
  samplingPercentage: string;
  /** In minutes. */
  sessionTimeout: string;
  filters: FilterRow[];
  role: ServiceRoleChoice;
  isEnabled: boolean;
}

export interface FilterRowErrors {
  key?: string;
  value?: string;
}

type CheckedField = Exclude<
  keyof ConfigurationFormValues,
  'logGroupChoice' | 'filters' | 'isEnabled'
>;

export type ConfigurationFormErrors = Partial<Record<CheckedField, string | null>> & {
  filters?: FilterRowErrors[];
};

export const EMPTY_FILTER: FilterRow = {
  key: '',
  operator: 'Equals',
  valueType: 'TEXT',
  value: '',
};

export function newConfigurationValues(defaultRoleName: string): ConfigurationFormValues {
  return {
    name: '',
    description: '',
    serviceName: '',
    logGroupChoice: 'NAMES',
    logGroups: '',
    evaluatorIds: [],
    samplingPercentage: '10',
    sessionTimeout: '',
    filters: [],
    role: { mode: 'new', roleName: defaultRoleName },
    isEnabled: true,
  };
}

function logGroupsError(text: string): string | undefined {
  const names = parseLines(text);
  if (names.length === 0) return 'Enter at least one.';
  return names.every((name) => LOG_GROUP_PATTERN.test(name))
    ? undefined
    : 'Use letters, numbers and the characters . - _ / # in each name.';
}

function samplingError(text: string): string | undefined {
  const percentage = Number(text);
  const isValid =
    NUMBER_PATTERN.test(text.trim()) &&
    percentage >= MIN_SAMPLING_PERCENTAGE &&
    percentage <= MAX_SAMPLING_PERCENTAGE;
  return isValid ? undefined : 'Enter a number from 0.01 to 100.';
}

function sessionTimeoutError(text: string): string | undefined {
  if (!text.trim()) return undefined;
  const isValid =
    WHOLE_NUMBER_PATTERN.test(text.trim()) && Number(text) <= MAX_SESSION_TIMEOUT_MINUTES;
  return isValid ? undefined : 'Enter a whole number from 1 to 1440.';
}

// The service's pattern for the key of a filter
const FILTER_KEY_PATTERN = /^[a-zA-Z0-9._-]+$/;

function filterErrors({ key, valueType, value }: FilterRow): FilterRowErrors {
  const errors: FilterRowErrors = {};
  if (!key.trim()) errors.key = 'Enter a key.';
  else if (!FILTER_KEY_PATTERN.test(key.trim())) {
    errors.key = 'Use letters, numbers and the characters . _ - in a key.';
  }
  if (valueType === 'TEXT' && !value) errors.value = 'Enter a value.';
  if (valueType === 'NUMBER' && !NUMBER_PATTERN.test(value.trim())) {
    errors.value = 'Enter a number.';
  }
  return errors;
}

/** A filter that is one of the `storedFilters` is not checked. */
export function validateConfigurationForm(
  values: ConfigurationFormValues,
  storedFilters: readonly FilterRow[] = [],
): ConfigurationFormErrors {
  const isStored = (row: FilterRow) => storedFilters.some((filter) => isSameValue(filter, row));
  const { name, evaluatorIds } = values;
  const hasEvaluators = evaluatorIds.length > 0 && evaluatorIds.length <= MAX_EVALUATORS;
  let nameError: string | undefined;
  if (!name) nameError = 'Enter a name.';
  else if (!NAME_PATTERN.test(name)) {
    nameError = 'Start with a letter. Up to 48 letters, numbers and underscores (_).';
  }
  return {
    name: nameError,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH ? 'Use up to 200 characters.' : undefined,
    serviceName: values.serviceName.trim() ? undefined : 'Enter the service name of the agent.',
    logGroups: logGroupsError(values.logGroups),
    evaluatorIds: hasEvaluators ? undefined : EVALUATORS_CONSTRAINT,
    samplingPercentage: samplingError(values.samplingPercentage),
    sessionTimeout: sessionTimeoutError(values.sessionTimeout),
    filters: values.filters.map((row) => (isStored(row) ? {} : filterErrors(row))),
    role: serviceRoleError(values.role),
  };
}

export function hasConfigurationErrors({
  filters = [],
  ...errors
}: ConfigurationFormErrors): boolean {
  return (
    Object.values(errors).some(Boolean) || filters.some(({ key, value }) => Boolean(key ?? value))
  );
}

function toFilter({ key, operator, valueType, value }: FilterRow): EvaluationFilter {
  if (valueType === 'NUMBER') return { key: key.trim(), operator, value: Number(value) };
  if (valueType === 'BOOLEAN') return { key: key.trim(), operator, value: value === 'true' };
  return { key: key.trim(), operator, value };
}

function toFilterRow({ key, operator, value }: EvaluationFilter): FilterRow {
  const valueTypes: Partial<Record<string, FilterValueType>> = {
    number: 'NUMBER',
    boolean: 'BOOLEAN',
  };
  return { key, operator, valueType: valueTypes[typeof value] ?? 'TEXT', value: String(value) };
}

function toSettings(values: ConfigurationFormValues): EvaluationSettings {
  const logGroups = parseLines(values.logGroups);
  const hasNames = values.logGroupChoice === 'NAMES';
  return {
    ...(values.description ? { description: values.description } : {}),
    serviceNames: [values.serviceName.trim()],
    logGroupNames: hasNames ? logGroups : [],
    logGroupNamePrefixes: hasNames ? [] : logGroups,
    evaluatorIds: values.evaluatorIds,
    samplingPercentage: Number(values.samplingPercentage),
    sessionTimeoutMinutes: values.sessionTimeout.trim() ? Number(values.sessionTimeout) : null,
    filters: values.filters.map(toFilter),
  };
}

export function toCreateConfigurationInput(
  values: ConfigurationFormValues,
): WithRole<CreateEvaluationConfigurationInput> {
  const { name, role, isEnabled } = values;
  return { name, ...toSettings(values), role, isEnabled };
}

export function configurationFormValues(
  configuration: EvaluationConfiguration,
): ConfigurationFormValues {
  const { logGroupNames, logGroupNamePrefixes } = configuration;
  const hasOnlyPrefixes = logGroupNames.length === 0 && logGroupNamePrefixes.length > 0;
  return {
    name: configuration.name,
    description: configuration.description ?? '',
    serviceName: configuration.serviceNames[0] ?? '',
    logGroupChoice: hasOnlyPrefixes ? 'PREFIXES' : 'NAMES',
    logGroups: (hasOnlyPrefixes ? logGroupNamePrefixes : logGroupNames).join('\n'),
    evaluatorIds: configuration.evaluatorIds,
    samplingPercentage: String(configuration.samplingPercentage ?? ''),
    sessionTimeout: String(configuration.sessionTimeoutMinutes ?? ''),
    filters: configuration.filters.map(toFilterRow),
    role: { mode: 'existing', roleArn: configuration.roleArn },
    isEnabled: configuration.isEnabled,
  };
}

/** What the user changed since the form was opened. Null when the user changed nothing. */
export function configurationChanges(
  opened: EvaluationConfiguration,
  values: ConfigurationFormValues,
): WithOptionalRole<UpdateEvaluationConfigurationInput> | null {
  const openedValues = configurationFormValues(opened);
  const { role } = changedFields(openedValues, values);
  const settings = changedFields(toSettings(openedValues), toSettings(values));
  if (!role && Object.keys(settings).length === 0) return null;
  // The service takes only one of the two, so they are sent together
  const { logGroupNames, logGroupNamePrefixes } = toSettings(values);
  const hasNewLogGroups = 'logGroupNames' in settings || 'logGroupNamePrefixes' in settings;
  return {
    ...settings,
    ...(hasNewLogGroups ? { logGroupNames, logGroupNamePrefixes } : {}),
    ...(role ? { role } : {}),
    loaded: { updatedAt: opened.updatedAt },
  };
}

/** The two kinds of log group names are one setting: the service takes only one of them. */
const LOG_GROUP_FIELDS = ['logGroupChoice', 'logGroups'] as const;

/** A value that was stored when the form was `firstOpened`, or is now (`opened`), blocks nothing. */
export function validateConfigurationChanges(
  values: ConfigurationFormValues,
  firstOpened: ConfigurationFormValues,
  opened = firstOpened,
): ConfigurationFormErrors {
  const stored = storedStates(firstOpened, opened);
  const errors = validateConfigurationForm(
    values,
    stored.flatMap(({ filters }) => filters),
  );
  return errorsOfEdits(
    { ...errors, description: values.description ? errors.description : DESCRIPTION_REMOVED },
    values,
    stored,
    { logGroups: LOG_GROUP_FIELDS },
  );
}

/** The user's changes in a configuration that was changed elsewhere meanwhile. */
export function reapplyConfigurationEdits(
  opened: ConfigurationFormValues,
  current: ConfigurationFormValues,
  reopened: ConfigurationFormValues,
): ConfigurationFormValues {
  return reapplyFields(opened, current, reopened, [LOG_GROUP_FIELDS]);
}

function filterText({ key, operator, value }: FilterRow): string {
  return `${key} ${FILTER_OPERATOR_LABELS[operator].toLowerCase()} ${value}`;
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeConfiguration(values: ConfigurationFormValues): FieldTexts {
  const logGroups = parseLines(values.logGroups).join(', ');
  const hasNames = values.logGroupChoice === 'NAMES';
  return {
    Description: values.description,
    'Service name': values.serviceName,
    'Log group names': hasNames ? logGroups : '',
    'Log group name prefixes': hasNames ? '' : logGroups,
    Evaluators: values.evaluatorIds.join(', '),
    'Sampling percentage': values.samplingPercentage,
    'Session timeout': values.sessionTimeout,
    Filters: values.filters.map(filterText).join(', '),
    'Service role': describeServiceRole(values.role),
  };
}
