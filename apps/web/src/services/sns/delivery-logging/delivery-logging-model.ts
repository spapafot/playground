import type {
  DeliveryLogging,
  DeliveryLoggingRoles,
  LoggingProtocol,
  TopicType,
} from '../sns-types';

export type LoggingRoleMode = 'new' | 'existing';

export interface DeliveryLoggingValues {
  /** Nothing is logged while this is empty. */
  protocols: LoggingProtocol[];
  /** As typed, in percent. */
  successSampleRate: string;
  roleMode: LoggingRoleMode;
  successRoleArn: string;
  failureRoleArn: string;
}

export type DeliveryLoggingField = 'successSampleRate' | 'successRoleArn' | 'failureRoleArn';

export type DeliveryLoggingErrors = Partial<Record<DeliveryLoggingField, string>>;

export const LOGGING_PROTOCOL_LABELS: Record<LoggingProtocol, string> = {
  Lambda: 'AWS Lambda',
  SQS: 'Amazon SQS',
  HTTP: 'HTTP/S',
  Application: 'Platform application endpoint',
  Firehose: 'Amazon Data Firehose',
};

/** FIFO topics deliver only to Amazon SQS queues. */
export const LOGGING_PROTOCOLS_BY_TYPE: Record<TopicType, LoggingProtocol[]> = {
  Standard: ['Lambda', 'SQS', 'HTTP', 'Application', 'Firehose'],
  FIFO: ['SQS'],
};

const MAX_PERCENT = 100;
const PERCENT_PATTERN = /^\d{1,3}$/;
const DEFAULT_SAMPLE_RATE = '100';
const ROLE_ARN_PREFIX = 'arn:aws:iam::';

export const DEFAULT_DELIVERY_LOGGING_VALUES: DeliveryLoggingValues = {
  protocols: [],
  successSampleRate: DEFAULT_SAMPLE_RATE,
  roleMode: 'new',
  successRoleArn: '',
  failureRoleArn: '',
};

/** The form has one set of roles and one rate, as in the console; the first protocol fills them. */
export function deliveryLoggingValuesFrom(settings: DeliveryLogging[]): DeliveryLoggingValues {
  const [first] = settings;
  if (!first) return DEFAULT_DELIVERY_LOGGING_VALUES;
  return {
    protocols: settings.map(({ protocol }) => protocol),
    successSampleRate: String(first.successSampleRate ?? 0),
    roleMode: 'existing',
    successRoleArn: first.successRoleArn ?? '',
    failureRoleArn: first.failureRoleArn ?? '',
  };
}

/** The chosen protocols that the topic type can deliver to. */
function activeProtocols(values: DeliveryLoggingValues, type: TopicType): LoggingProtocol[] {
  return LOGGING_PROTOCOLS_BY_TYPE[type].filter((protocol) => values.protocols.includes(protocol));
}

export function needsNewLoggingRoles(values: DeliveryLoggingValues, type: TopicType): boolean {
  return values.roleMode === 'new' && activeProtocols(values, type).length > 0;
}

export function withLoggingRoles(
  values: DeliveryLoggingValues,
  roles: DeliveryLoggingRoles,
): DeliveryLoggingValues {
  return { ...values, ...roles, roleMode: 'existing' };
}

export function validateDeliveryLogging(
  values: DeliveryLoggingValues,
  type: TopicType,
): DeliveryLoggingErrors {
  if (activeProtocols(values, type).length === 0) return {};

  const errors: DeliveryLoggingErrors = {};
  const sampleRate = values.successSampleRate.trim();
  if (!PERCENT_PATTERN.test(sampleRate) || Number(sampleRate) > MAX_PERCENT) {
    errors.successSampleRate = 'Enter a whole number from 0 to 100.';
  }
  if (values.roleMode === 'new') return errors;

  const successRoleArn = values.successRoleArn.trim();
  const failureRoleArn = values.failureRoleArn.trim();
  if (successRoleArn === '' && failureRoleArn === '') {
    errors.successRoleArn = 'Choose a role for successful or for failed deliveries.';
  }
  if (successRoleArn !== '' && !successRoleArn.startsWith(ROLE_ARN_PREFIX)) {
    errors.successRoleArn = 'Enter a role ARN.';
  }
  if (failureRoleArn !== '' && !failureRoleArn.startsWith(ROLE_ARN_PREFIX)) {
    errors.failureRoleArn = 'Enter a role ARN.';
  }
  return errors;
}

/** The SNS attributes of the chosen protocols, such as SQSSuccessFeedbackRoleArn. */
export function buildDeliveryLoggingAttributes(
  values: DeliveryLoggingValues,
  type: TopicType,
): Record<string, string> {
  return Object.assign(
    {},
    ...activeProtocols(values, type).map((protocol) => ({
      ...(values.successRoleArn.trim()
        ? {
            [`${protocol}SuccessFeedbackRoleArn`]: values.successRoleArn.trim(),
            [`${protocol}SuccessFeedbackSampleRate`]: values.successSampleRate.trim(),
          }
        : {}),
      ...(values.failureRoleArn.trim()
        ? { [`${protocol}FailureFeedbackRoleArn`]: values.failureRoleArn.trim() }
        : {}),
    })),
  ) as Record<string, string>;
}

/**
 * The attributes that change between two states of the form. An empty role stops the logging of a
 * protocol; SNS refuses an empty sample rate, which has no effect without a role anyway.
 */
export function buildDeliveryLoggingChanges(
  initial: DeliveryLoggingValues,
  values: DeliveryLoggingValues,
  type: TopicType,
): Record<string, string> {
  const before = buildDeliveryLoggingAttributes(initial, type);
  const after = buildDeliveryLoggingAttributes(values, type);
  const changed = Object.entries(after).filter(([name, value]) => before[name] !== value);
  const clearedRoles = Object.keys(before).filter(
    (name) => !(name in after) && name.endsWith('RoleArn'),
  );
  return Object.fromEntries([
    ...changed,
    ...clearedRoles.map((name): [string, string] => [name, '']),
  ]);
}
