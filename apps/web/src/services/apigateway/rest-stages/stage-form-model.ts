import { changedFields } from '../../../utils/changed-fields';
import type { AccountSettings } from '../apigateway-types';
import { definedChanges, mapChanges } from '../map-changes';
import type {
  CanaryChanges,
  CanaryInput,
  CanarySettings,
  LoggingLevel,
  RestStageDetail,
  StageSettingsChanges,
} from './rest-stages-types';

const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_VARIABLE_NAME_LENGTH = 64;
const MAX_VARIABLE_VALUE_LENGTH = 512;
const MAX_STAGE_NAME_LENGTH = 128;
const MAX_PERCENT = 100;
/** API Gateway's account limits when the account answers none. */
const DEFAULT_RATE_LIMIT = 10000;
const DEFAULT_BURST_LIMIT = 5000;
const VARIABLE_NAME_PATTERN = /^[A-Za-z0-9_]+$/;
const VARIABLE_VALUE_PATTERN = /^[A-Za-z0-9\-._~:/?#&=, ]+$/;
const STAGE_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const LOG_DESTINATION_PATTERN = /^arn:aws[a-z-]*:(logs|firehose):[a-z0-9-]+:\d{12}:.+$/;
const REQUEST_ID_VARIABLES = ['$context.requestId', '$context.extendedRequestId'];
const NUMBER_PATTERN = /^\d+(\.\d+)?$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;

/** The console's JSON example for access logs. */
export const DEFAULT_ACCESS_LOG_FORMAT = JSON.stringify({
  requestId: '$context.requestId',
  ip: '$context.identity.sourceIp',
  caller: '$context.identity.caller',
  user: '$context.identity.user',
  requestTime: '$context.requestTime',
  httpMethod: '$context.httpMethod',
  resourcePath: '$context.resourcePath',
  status: '$context.status',
  protocol: '$context.protocol',
  responseLength: '$context.responseLength',
});

export const LOGGING_LEVEL_OPTIONS: { value: LoggingLevel; label: string }[] = [
  { value: 'OFF', label: 'Off' },
  { value: 'ERROR', label: 'Errors only' },
  { value: 'INFO', label: 'Errors and info logs' },
];

export function formatLoggingLevel(level: LoggingLevel): string {
  return LOGGING_LEVEL_OPTIONS.find((option) => option.value === level)?.label ?? level;
}

export interface VariableRow {
  name: string;
  value: string;
}

export interface VariableRowErrors {
  name?: string;
  value?: string;
}

export function toVariableRows(variables: Record<string, string>): VariableRow[] {
  return Object.entries(variables)
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([name, value]) => ({ name, value }));
}

export function toVariables(rows: VariableRow[]): Record<string, string> {
  return Object.fromEntries(rows.map((row) => [row.name.trim(), row.value]));
}

function variableNameError(name: string, seen: Set<string>): string | undefined {
  if (!name) return 'Enter a variable name.';
  if (name.length > MAX_VARIABLE_NAME_LENGTH) {
    return `Use at most ${MAX_VARIABLE_NAME_LENGTH} characters.`;
  }
  if (!VARIABLE_NAME_PATTERN.test(name)) {
    return 'Variable names can contain only letters, numbers and underscores.';
  }
  if (seen.has(name)) return `The variable ${name} is already defined.`;
  return undefined;
}

function variableValueError(value: string): string | undefined {
  if (!value) return 'Enter a value.';
  if (value.length > MAX_VARIABLE_VALUE_LENGTH) {
    return `Use at most ${MAX_VARIABLE_VALUE_LENGTH} characters.`;
  }
  if (!VARIABLE_VALUE_PATTERN.test(value)) {
    return 'Values can contain only letters, numbers, spaces and the characters - . _ ~ : / ? # & = ,';
  }
  return undefined;
}

/** One entry per row; an empty object means the row is fine. */
export function validateVariableRows(rows: VariableRow[]): VariableRowErrors[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    const name = row.name.trim();
    const errors: VariableRowErrors = {
      name: variableNameError(name, seen),
      value: variableValueError(row.value),
    };
    seen.add(name);
    return errors;
  });
}

export function hasRowErrors(errors: VariableRowErrors[]): boolean {
  return errors.some((error) => error.name !== undefined || error.value !== undefined);
}

export interface StageFormValues {
  description: string;
  throttlingEnabled: boolean;
  rateLimit: string;
  burstLimit: string;
  loggingLevel: LoggingLevel;
  dataTrace: boolean;
  detailedMetrics: boolean;
  tracingEnabled: boolean;
  /** Null for none. */
  clientCertificateId: string | null;
  /** Null for none. */
  webAclArn: string | null;
  accessLogEnabled: boolean;
  accessLogDestinationArn: string;
  accessLogFormat: string;
}

export type StageFormErrors = Partial<Record<keyof StageFormValues, string>>;

/** A stage without limits of its own starts from the account's, as the console shows them. */
export function toStageFormValues(
  stage: RestStageDetail,
  account: AccountSettings | undefined,
): StageFormValues {
  const rateLimit =
    stage.throttling.rateLimit ?? account?.throttling.rateLimit ?? DEFAULT_RATE_LIMIT;
  const burstLimit =
    stage.throttling.burstLimit ?? account?.throttling.burstLimit ?? DEFAULT_BURST_LIMIT;
  return {
    description: stage.description ?? '',
    throttlingEnabled: stage.throttling.enabled,
    rateLimit: String(rateLimit),
    burstLimit: String(burstLimit),
    loggingLevel: stage.logging.level,
    dataTrace: stage.logging.dataTrace,
    detailedMetrics: stage.logging.detailedMetrics,
    tracingEnabled: stage.tracingEnabled,
    clientCertificateId: stage.clientCertificateId,
    webAclArn: stage.webAclArn,
    accessLogEnabled: stage.accessLog !== null,
    accessLogDestinationArn: stage.accessLog?.destinationArn ?? '',
    accessLogFormat: stage.accessLog?.format ?? '',
  };
}

function accessLogErrors(values: StageFormValues): StageFormErrors {
  if (!values.accessLogEnabled) return {};
  const errors: StageFormErrors = {};
  if (!LOG_DESTINATION_PATTERN.test(values.accessLogDestinationArn.trim())) {
    errors.accessLogDestinationArn =
      'Enter the ARN of a CloudWatch Logs log group or a Firehose stream.';
  }
  if (!values.accessLogFormat.trim()) {
    errors.accessLogFormat = 'Enter a log format.';
  } else if (!REQUEST_ID_VARIABLES.some((variable) => values.accessLogFormat.includes(variable))) {
    errors.accessLogFormat =
      'The format must include $context.requestId or $context.extendedRequestId.';
  }
  return errors;
}

function throttlingErrors(values: StageFormValues): StageFormErrors {
  if (!values.throttlingEnabled) return {};
  const errors: StageFormErrors = {};
  if (!NUMBER_PATTERN.test(values.rateLimit.trim())) {
    errors.rateLimit = 'Enter a number of requests per second, 0 or more.';
  }
  if (!WHOLE_NUMBER_PATTERN.test(values.burstLimit.trim())) {
    errors.burstLimit = 'Enter a whole number of requests, 0 or more.';
  }
  return errors;
}

/**
 * hasLogsRole: whether the account has a CloudWatch Logs role, which API Gateway needs before
 * a stage may write execution logs or trace data.
 */
export function validateStageForm(values: StageFormValues, hasLogsRole: boolean): StageFormErrors {
  const errors: StageFormErrors = { ...throttlingErrors(values), ...accessLogErrors(values) };
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Use at most ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  if (!hasLogsRole && values.loggingLevel !== 'OFF') {
    errors.loggingLevel = 'Set a CloudWatch Logs role in Settings to turn on CloudWatch logs.';
  }
  if (!hasLogsRole && values.dataTrace) {
    errors.dataTrace = 'Set a CloudWatch Logs role in Settings to turn on data tracing.';
  }
  return errors;
}

function buildStageSettings(values: StageFormValues) {
  return {
    description: values.description.trim(),
    tracingEnabled: values.tracingEnabled,
    clientCertificateId: values.clientCertificateId,
    webAclArn: values.webAclArn,
    logging: {
      level: values.loggingLevel,
      dataTrace: values.dataTrace,
      detailedMetrics: values.detailedMetrics,
    },
    throttling: values.throttlingEnabled
      ? { rateLimit: Number(values.rateLimit), burstLimit: Number(values.burstLimit) }
      : null,
    accessLog: values.accessLogEnabled
      ? {
          destinationArn: values.accessLogDestinationArn.trim(),
          format: values.accessLogFormat.trim(),
        }
      : null,
  };
}

/**
 * What the user changed since the form was opened with `opened`, or null for nothing. A stage that
 * follows the account's limits goes on doing so when only something else changes. A group that is
 * off in the `stored` stage goes in whole, as one part of it would not turn it on.
 */
export function stageSettingsChanges(
  opened: StageFormValues,
  values: StageFormValues,
  stored: Pick<RestStageDetail, 'throttling' | 'accessLog'>,
): StageSettingsChanges | null {
  const loaded = buildStageSettings(opened);
  const changes = changedFields(loaded, buildStageSettings(values));
  if (Object.keys(changes).length === 0) return null;
  const { logging, throttling, accessLog } = changes;
  const isThrottled = stored.throttling.enabled;
  const isLogged = stored.accessLog !== null;
  return {
    ...changes,
    ...(logging && { logging: changedFields(loaded.logging, logging) }),
    ...(throttling &&
      loaded.throttling &&
      isThrottled && { throttling: changedFields(loaded.throttling, throttling) }),
    ...(accessLog &&
      loaded.accessLog &&
      isLogged && { accessLog: changedFields(loaded.accessLog, accessLog) }),
    ...((throttling || accessLog) && {
      loaded: {
        ...(throttling && { throttling: isThrottled }),
        ...(accessLog && { accessLog: isLogged }),
      },
    }),
  };
}

/** For a save that was refused: which groups are on or off now, unlike when the form opened. */
export function describeSwitchedGroups(opened: RestStageDetail, stored: RestStageDetail): string {
  const { throttling, accessLog } = stored;
  const sentences: string[] = [];
  if (throttling.enabled !== opened.throttling.enabled) {
    sentences.push(
      !throttling.enabled
        ? 'Throttling is off now.'
        : throttling.rateLimit === null || throttling.burstLimit === null
          ? "Throttling is on now, with the account's limits."
          : `Throttling is on now, with a rate of ${throttling.rateLimit} and a burst of ${throttling.burstLimit}.`,
    );
  }
  if ((accessLog === null) !== (opened.accessLog === null)) {
    sentences.push(
      accessLog
        ? `Access logs go to ${accessLog.destinationArn} now, with the format ${accessLog.format}.`
        : 'Custom access logging is off now.',
    );
  }
  return sentences.join(' ');
}

/** For a save that was refused: the canary that the stage has now. */
export function describeCanary({ percentTraffic, stageVariableOverrides }: CanarySettings): string {
  const overrides = Object.entries(stageVariableOverrides).map(
    ([name, value]) => `${name} = ${value}`,
  );
  const share = `The stage has a canary now, with ${percentTraffic}% of the requests`;
  return overrides.length > 0
    ? `${share} and the stage variable overrides ${overrides.join(', ')}.`
    : `${share} and no stage variable overrides.`;
}

export interface CanaryFormValues {
  percentTraffic: string;
  overrides: VariableRow[];
}

export function percentError(percentTraffic: string): string | undefined {
  const percent = Number(percentTraffic);
  if (!NUMBER_PATTERN.test(percentTraffic.trim()) || percent > MAX_PERCENT) {
    return 'Enter a percentage from 0 to 100.';
  }
  return undefined;
}

export function buildCanaryInput(values: CanaryFormValues): CanaryInput {
  return {
    percentTraffic: Number(values.percentTraffic),
    stageVariableOverrides: toVariables(values.overrides),
    useStageCache: false,
  };
}

/** What the user changed since the form was opened with `opened`, or null for nothing. */
export function canaryChanges(
  opened: CanarySettings,
  values: CanaryFormValues,
): CanaryChanges | null {
  const percentTraffic = Number(values.percentTraffic);
  return definedChanges<CanaryChanges>({
    percentTraffic: percentTraffic === opened.percentTraffic ? undefined : percentTraffic,
    stageVariableOverrides: mapChanges(
      opened.stageVariableOverrides,
      toVariables(values.overrides),
    ),
  });
}

export interface CreateStageValues {
  stageName: string;
  description: string;
  deploymentId: string | null;
}

export type CreateStageErrors = Partial<Record<keyof CreateStageValues, string>>;

export function validateCreateStage(
  values: CreateStageValues,
  existingNames: readonly string[],
): CreateStageErrors {
  const errors: CreateStageErrors = {};
  const name = values.stageName.trim();
  if (!name) {
    errors.stageName = 'Enter a stage name.';
  } else if (name.length > MAX_STAGE_NAME_LENGTH || !STAGE_NAME_PATTERN.test(name)) {
    errors.stageName =
      'Stage names can contain only alphanumeric characters, hyphens and underscores.';
  } else if (existingNames.includes(name)) {
    errors.stageName = `A stage named ${name} already exists.`;
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `Use at most ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  if (!values.deploymentId) errors.deploymentId = 'Choose a deployment.';
  return errors;
}
