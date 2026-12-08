import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../config';
import { getJsonErrorText } from '../../../utils/json';
import { topicTypeFromArn } from '../sns-format';
import type {
  CreateSubscriptionInput,
  FilterPolicyScope,
  SubscriptionDetail,
  SubscriptionProtocol,
} from '../sns-types';

export type SubscriptionFormMode = 'create' | 'edit';

export interface SubscriptionFormValues {
  topicArn: string;
  protocol: SubscriptionProtocol | null;
  endpoint: string;
  /** Only used by Amazon Data Firehose subscriptions. */
  subscriptionRoleArn: string;
  /** Create only: let the topic send to an Amazon SQS endpoint through the queue policy. */
  allowQueueAccess: boolean;
  /** Create only: let the topic invoke an AWS Lambda endpoint through the function policy. */
  allowFunctionInvoke: boolean;
  rawMessageDelivery: boolean;
  filterPolicyEnabled: boolean;
  filterPolicyScope: FilterPolicyScope;
  filterPolicy: string;
  redrivePolicyEnabled: boolean;
  deadLetterQueueArn: string;
}

export type SubscriptionFormField =
  | 'topicArn'
  | 'protocol'
  | 'endpoint'
  | 'subscriptionRoleArn'
  | 'filterPolicy'
  | 'deadLetterQueueArn';

export type SubscriptionFormErrors = Partial<Record<SubscriptionFormField, string>>;

interface ProtocolOption {
  value: SubscriptionProtocol;
  label: string;
}

interface EndpointField {
  description: string;
  placeholder: string;
  /** Returns the reason a non-empty endpoint is invalid, or undefined. */
  validate: (endpoint: string) => string | undefined;
}

const JSON_INDENT_SPACES = 2;
const ARN_TAIL = `${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}`;

const TOPIC_ARN_PATTERN = /^arn:aws:sns:[a-z0-9-]+:\d{12}:[A-Za-z0-9_-]+(\.fifo)?$/;
const QUEUE_ARN_PATTERN = /^arn:aws:sqs:[a-z0-9-]+:\d{12}:[A-Za-z0-9_-]+(\.fifo)?$/;
const FUNCTION_ARN_PATTERN =
  /^arn:aws:lambda:[a-z0-9-]+:\d{12}:function:[A-Za-z0-9_-]+(:[\w$-]+)?$/;
const STREAM_ARN_PATTERN = /^arn:aws:firehose:[a-z0-9-]+:\d{12}:deliverystream\/[\w.-]+$/;
const APPLICATION_ENDPOINT_ARN_PATTERN = /^arn:aws:sns:[a-z0-9-]+:\d{12}:endpoint\/.+$/;
const ROLE_ARN_PATTERN = /^arn:aws:iam::\d{12}:role\/.+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_NUMBER_PATTERN = /^\+[1-9]\d{1,14}$/;

/** Console order. */
export const PROTOCOL_OPTIONS: ProtocolOption[] = [
  { value: 'firehose', label: 'Amazon Data Firehose' },
  { value: 'sqs', label: 'Amazon SQS' },
  { value: 'lambda', label: 'AWS Lambda' },
  { value: 'email', label: 'Email' },
  { value: 'email-json', label: 'Email-JSON' },
  { value: 'http', label: 'HTTP' },
  { value: 'https', label: 'HTTPS' },
  { value: 'application', label: 'Platform application endpoint' },
  { value: 'sms', label: 'SMS' },
];

/** Protocols whose subscriptions stay pending until the endpoint confirms them. */
const CONFIRMATION_PROTOCOLS = new Set<string>(['email', 'email-json', 'http', 'https']);
const RAW_DELIVERY_PROTOCOLS = new Set<string>(['sqs', 'http', 'https', 'firehose']);

function urlStartingWith(scheme: string): (endpoint: string) => string | undefined {
  return (endpoint) => {
    const message = `Enter a URL that starts with ${scheme}.`;
    if (!endpoint.startsWith(scheme)) {
      return message;
    }
    try {
      new URL(endpoint);
      return undefined;
    } catch {
      return message;
    }
  };
}

function matching(pattern: RegExp, message: string): (endpoint: string) => string | undefined {
  return (endpoint) => (pattern.test(endpoint) ? undefined : message);
}

const EMAIL_DESCRIPTION = 'An email address that can receive notifications from Amazon SNS.';
const EMAIL_FIELD: EndpointField = {
  description: EMAIL_DESCRIPTION,
  placeholder: 'test@example.com',
  validate: matching(EMAIL_PATTERN, 'Enter a valid email address.'),
};

export const ENDPOINT_FIELDS: Record<SubscriptionProtocol, EndpointField> = {
  firehose: {
    description: 'An Amazon Data Firehose delivery stream ARN.',
    placeholder: `arn:aws:firehose:${ARN_TAIL}:deliverystream/MyStream`,
    validate: matching(STREAM_ARN_PATTERN, 'Enter an Amazon Data Firehose stream ARN.'),
  },
  sqs: {
    description: 'An Amazon SQS queue ARN.',
    placeholder: `arn:aws:sqs:${ARN_TAIL}:MyQueue`,
    validate: matching(QUEUE_ARN_PATTERN, 'Enter an Amazon SQS queue ARN.'),
  },
  lambda: {
    description: 'An AWS Lambda function ARN.',
    placeholder: `arn:aws:lambda:${ARN_TAIL}:function:MyFunction`,
    validate: matching(FUNCTION_ARN_PATTERN, 'Enter an AWS Lambda function ARN.'),
  },
  email: EMAIL_FIELD,
  'email-json': EMAIL_FIELD,
  http: {
    description: 'A URL that starts with http://.',
    placeholder: 'http://www.example.com',
    validate: urlStartingWith('http://'),
  },
  https: {
    description: 'A URL that starts with https://.',
    placeholder: 'https://www.example.com',
    validate: urlStartingWith('https://'),
  },
  application: {
    description: 'A platform application endpoint ARN.',
    placeholder: `arn:aws:sns:${ARN_TAIL}:endpoint/GCM/MyApplication/MyEndpoint`,
    validate: matching(
      APPLICATION_ENDPOINT_ARN_PATTERN,
      'Enter a platform application endpoint ARN.',
    ),
  },
  sms: {
    description: 'A mobile phone number that can receive notifications from Amazon SNS.',
    placeholder: '+15555550100',
    validate: matching(
      PHONE_NUMBER_PATTERN,
      'Enter a phone number in E.164 format, for example +15555550100.',
    ),
  },
};

export function protocolLabel(protocol: string): string {
  return PROTOCOL_OPTIONS.find((option) => option.value === protocol)?.label ?? protocol;
}

function isFifoTopicArn(topicArn: string): boolean {
  return topicArn.trim() !== '' && topicTypeFromArn(topicArn.trim()) === 'FIFO';
}

/** FIFO topics only deliver to Amazon SQS. */
export function protocolOptionsFor(topicArn: string): ProtocolOption[] {
  return isFifoTopicArn(topicArn)
    ? PROTOCOL_OPTIONS.filter((option) => option.value === 'sqs')
    : PROTOCOL_OPTIONS;
}

export function needsConfirmation(protocol: string | null): boolean {
  return protocol !== null && CONFIRMATION_PROTOCOLS.has(protocol);
}

export function supportsRawMessageDelivery(protocol: string | null): boolean {
  return protocol !== null && RAW_DELIVERY_PROTOCOLS.has(protocol);
}

export function createDefaultValues(topicArn = ''): SubscriptionFormValues {
  return {
    topicArn,
    protocol: null,
    endpoint: '',
    subscriptionRoleArn: '',
    // On by default: without the statement the emulator drops every delivery silently
    allowQueueAccess: true,
    allowFunctionInvoke: true,
    rawMessageDelivery: false,
    filterPolicyEnabled: false,
    filterPolicyScope: 'MessageAttributes',
    filterPolicy: '',
    redrivePolicyEnabled: false,
    deadLetterQueueArn: '',
  };
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Returns the queue ARN of a RedrivePolicy attribute, or null when it has none. */
export function deadLetterQueueArnOf(redrivePolicy: string | null): string | null {
  if (!redrivePolicy) {
    return null;
  }
  const target = parseJsonObject(redrivePolicy)?.deadLetterTargetArn;
  return typeof target === 'string' ? target : null;
}

/** Pretty-prints JSON; returns the text unchanged when it does not parse. */
export function prettyPrintJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, JSON_INDENT_SPACES);
  } catch {
    return text;
  }
}

function isKnownProtocol(protocol: string): protocol is SubscriptionProtocol {
  return PROTOCOL_OPTIONS.some((option) => option.value === protocol);
}

export function valuesFromSubscription(subscription: SubscriptionDetail): SubscriptionFormValues {
  const deadLetterQueueArn = deadLetterQueueArnOf(subscription.redrivePolicy);
  return {
    ...createDefaultValues(subscription.topicArn),
    protocol: isKnownProtocol(subscription.protocol) ? subscription.protocol : null,
    endpoint: subscription.endpoint,
    rawMessageDelivery: subscription.rawMessageDelivery,
    filterPolicyEnabled: subscription.filterPolicy !== null,
    filterPolicyScope: subscription.filterPolicyScope ?? 'MessageAttributes',
    filterPolicy: subscription.filterPolicy ? prettyPrintJson(subscription.filterPolicy) : '',
    redrivePolicyEnabled: deadLetterQueueArn !== null,
    deadLetterQueueArn: deadLetterQueueArn ?? '',
  };
}

function validateTopicArn(topicArn: string): string | undefined {
  if (!topicArn) {
    return 'Enter a topic ARN.';
  }
  return TOPIC_ARN_PATTERN.test(topicArn) ? undefined : 'Enter a valid topic ARN.';
}

function validateProtocol(values: SubscriptionFormValues): string | undefined {
  if (values.protocol === null) {
    return 'Choose a protocol.';
  }
  const isOffered = protocolOptionsFor(values.topicArn).some(
    (option) => option.value === values.protocol,
  );
  return isOffered ? undefined : 'FIFO topics support only the Amazon SQS protocol.';
}

function validateFilterPolicy(filterPolicy: string): string | undefined {
  if (!filterPolicy.trim()) {
    return 'Enter a filter policy.';
  }
  const syntaxError = getJsonErrorText(filterPolicy);
  if (syntaxError) {
    return syntaxError;
  }
  return parseJsonObject(filterPolicy) ? undefined : 'The filter policy must be a JSON object.';
}

/** Topic, protocol and endpoint cannot change after creation, so edit skips them. */
export function validateSubscriptionForm(
  values: SubscriptionFormValues,
  mode: SubscriptionFormMode,
): SubscriptionFormErrors {
  const errors: SubscriptionFormErrors = {};

  if (mode === 'create') {
    errors.topicArn = validateTopicArn(values.topicArn.trim());
    errors.protocol = validateProtocol(values);
    const endpoint = values.endpoint.trim();
    if (values.protocol !== null) {
      errors.endpoint = endpoint
        ? ENDPOINT_FIELDS[values.protocol].validate(endpoint)
        : 'Enter an endpoint.';
    }
    if (values.protocol === 'firehose') {
      const roleArn = values.subscriptionRoleArn.trim();
      errors.subscriptionRoleArn = ROLE_ARN_PATTERN.test(roleArn)
        ? undefined
        : 'Enter an IAM role ARN.';
    }
  }
  if (values.filterPolicyEnabled) {
    errors.filterPolicy = validateFilterPolicy(values.filterPolicy);
  }
  if (values.redrivePolicyEnabled && !values.deadLetterQueueArn) {
    errors.deadLetterQueueArn = 'Choose a dead-letter queue.';
  }

  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as SubscriptionFormErrors;
}

export function hasErrors(errors: SubscriptionFormErrors): boolean {
  return Object.keys(errors).length > 0;
}

function buildRedrivePolicy(deadLetterQueueArn: string): string {
  return JSON.stringify({ deadLetterTargetArn: deadLetterQueueArn });
}

/** Expects values that passed validation in create mode. */
export function buildCreateInput(values: SubscriptionFormValues): CreateSubscriptionInput {
  const protocol = values.protocol ?? 'sqs';
  const attributes: Record<string, string> = {};

  if (supportsRawMessageDelivery(protocol) && values.rawMessageDelivery) {
    attributes.RawMessageDelivery = 'true';
  }
  if (protocol === 'firehose') {
    attributes.SubscriptionRoleArn = values.subscriptionRoleArn.trim();
  }
  if (values.filterPolicyEnabled) {
    attributes.FilterPolicyScope = values.filterPolicyScope;
    attributes.FilterPolicy = values.filterPolicy.trim();
  }
  if (values.redrivePolicyEnabled) {
    attributes.RedrivePolicy = buildRedrivePolicy(values.deadLetterQueueArn);
  }

  return {
    topicArn: values.topicArn.trim(),
    protocol,
    endpoint: values.endpoint.trim(),
    ...(Object.keys(attributes).length > 0 ? { attributes } : {}),
    ...(protocol === 'sqs' ? { allowQueueAccess: values.allowQueueAccess } : {}),
    ...(protocol === 'lambda' ? { allowFunctionInvoke: values.allowFunctionInvoke } : {}),
  };
}

function isSameJson(first: string, second: string): boolean {
  const firstObject = parseJsonObject(first);
  const secondObject = parseJsonObject(second);
  if (!firstObject || !secondObject) {
    return first.trim() === second.trim();
  }
  return JSON.stringify(firstObject) === JSON.stringify(secondObject);
}

/**
 * The attributes that differ from the saved subscription. An empty FilterPolicy removes the
 * policy and its scope; an empty RedrivePolicy is what SNS expects to remove that policy.
 */
export function buildAttributeChanges(
  values: SubscriptionFormValues,
  subscription: SubscriptionDetail,
): Record<string, string> {
  const changes: Record<string, string> = {};

  if (
    supportsRawMessageDelivery(subscription.protocol) &&
    values.rawMessageDelivery !== subscription.rawMessageDelivery
  ) {
    changes.RawMessageDelivery = String(values.rawMessageDelivery);
  }

  if (values.filterPolicyEnabled) {
    const savedScope = subscription.filterPolicyScope ?? 'MessageAttributes';
    // The scope is applied first so the new policy is checked against the scope it is for.
    if (subscription.filterPolicy === null || values.filterPolicyScope !== savedScope) {
      changes.FilterPolicyScope = values.filterPolicyScope;
    }
    if (
      subscription.filterPolicy === null ||
      !isSameJson(values.filterPolicy, subscription.filterPolicy)
    ) {
      changes.FilterPolicy = values.filterPolicy.trim();
    }
  } else if (subscription.filterPolicy !== null) {
    changes.FilterPolicy = '';
  }

  const savedDeadLetterQueueArn = deadLetterQueueArnOf(subscription.redrivePolicy);
  if (values.redrivePolicyEnabled) {
    if (values.deadLetterQueueArn !== savedDeadLetterQueueArn) {
      changes.RedrivePolicy = buildRedrivePolicy(values.deadLetterQueueArn);
    }
  } else if (savedDeadLetterQueueArn !== null) {
    changes.RedrivePolicy = '';
  }

  return changes;
}
