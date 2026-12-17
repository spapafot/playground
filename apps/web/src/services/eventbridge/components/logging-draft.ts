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
}

export const NO_LOGGING: LoggingDraft = { level: 'OFF', includesData: false, logGroupName: '' };

export function chosenLogGroupName(logging: LoggingDraft, suggestedName: string): string {
  return logging.logGroupName.trim() || suggestedName;
}

export function logGroupNameError(
  logging: LoggingDraft,
  suggestedName: string,
): string | undefined {
  const isValid =
    logging.level === 'OFF' ||
    LOG_GROUP_NAME_PATTERN.test(chosenLogGroupName(logging, suggestedName));
  return isValid ? undefined : 'Use letters, numbers and . _ - / # only.';
}
