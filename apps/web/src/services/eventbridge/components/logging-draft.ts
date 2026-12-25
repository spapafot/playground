export type LogLevel = 'ERROR' | 'INFO' | 'TRACE';

export const LOG_LEVEL_LABELS: Record<LogLevel | 'OFF', string> = {
  OFF: 'Off',
  ERROR: 'Error',
  INFO: 'Info',
  TRACE: 'Trace',
};

const LOG_GROUP_NAME_PATTERN = /^[\w./#-]{1,512}$/;

/** What a pipe or an event bus logs to a CloudWatch log group, as typed in a form. */
export interface LoggingDraft {
  level: LogLevel | 'OFF';
  /** Adds the events themselves to the log. */
  includesData: boolean;
  /** Empty for the suggested group, which is named after the resource. */
  logGroupName: string;
  /** The resource logs already, but to no log group. An empty name then leaves that as it is. */
  goesElsewhere?: boolean;
}

export const NO_LOGGING: LoggingDraft = { level: 'OFF', includesData: false, logGroupName: '' };

interface StoredLogging {
  level: LogLevel;
  logGroupName: string | null;
}

export function toLoggingDraft(logging: StoredLogging | null, includesData: boolean): LoggingDraft {
  if (!logging) return NO_LOGGING;
  const { level, logGroupName } = logging;
  return {
    level,
    includesData,
    logGroupName: logGroupName ?? '',
    goesElsewhere: logGroupName === null,
  };
}

/** Undefined when the records keep going to a place that the form has no field for. */
export function chosenLogGroupName(
  logging: LoggingDraft,
  suggestedName: string,
): string | undefined {
  return logging.logGroupName.trim() || (logging.goesElsewhere ? undefined : suggestedName);
}

export function logGroupNameError(
  logging: LoggingDraft,
  suggestedName: string,
): string | undefined {
  const chosenName = chosenLogGroupName(logging, suggestedName);
  const isValid =
    logging.level === 'OFF' || chosenName === undefined || LOG_GROUP_NAME_PATTERN.test(chosenName);
  return isValid ? undefined : 'Use letters, numbers and . _ - / # only.';
}
