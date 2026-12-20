import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../config';

/** The formats the console offers, with the fields of the API Gateway developer guide. */
export const ACCESS_LOG_FORMATS = {
  CLF: '$context.identity.sourceIp - - [$context.requestTime] "$context.httpMethod $context.routeKey $context.protocol" $context.status $context.responseLength $context.requestId',
  JSON: '{ "requestId":"$context.requestId", "ip": "$context.identity.sourceIp", "requestTime":"$context.requestTime", "httpMethod":"$context.httpMethod","routeKey":"$context.routeKey", "status":"$context.status","protocol":"$context.protocol", "responseLength":"$context.responseLength" }',
  XML: '<request id="$context.requestId"> <ip>$context.identity.sourceIp</ip> <requestTime>$context.requestTime</requestTime> <httpMethod>$context.httpMethod</httpMethod> <routeKey>$context.routeKey</routeKey> <status>$context.status</status> <protocol>$context.protocol</protocol> <responseLength>$context.responseLength</responseLength> </request>',
  CSV: '$context.identity.sourceIp,$context.requestTime,$context.httpMethod,$context.routeKey,$context.protocol,$context.status,$context.responseLength,$context.requestId',
} as const;

export type AccessLogFormatName = keyof typeof ACCESS_LOG_FORMATS;
export type AccessLogFormats = Readonly<Record<AccessLogFormatName, string>>;

/** The same formats with the fields of a WebSocket API: connections, events and routes. */
export const WEBSOCKET_ACCESS_LOG_FORMATS: AccessLogFormats = {
  CLF: '$context.identity.sourceIp - - [$context.requestTime] "$context.eventType $context.routeKey $context.connectionId" $context.status $context.requestId',
  JSON: '{ "requestId":"$context.requestId", "ip": "$context.identity.sourceIp", "requestTime":"$context.requestTime", "eventType":"$context.eventType", "routeKey":"$context.routeKey", "status":"$context.status", "connectionId":"$context.connectionId" }',
  XML: '<request id="$context.requestId"> <ip>$context.identity.sourceIp</ip> <requestTime>$context.requestTime</requestTime> <eventType>$context.eventType</eventType> <routeKey>$context.routeKey</routeKey> <status>$context.status</status> <connectionId>$context.connectionId</connectionId> </request>',
  CSV: '$context.identity.sourceIp,$context.requestTime,$context.eventType,$context.routeKey,$context.status,$context.connectionId,$context.requestId',
};

/** A stage's access log settings, as HTTP and WebSocket stages both report them. */
export interface AccessLogSettings {
  destinationArn: string;
  format: string;
}

const LOG_GROUP_ARN_PATTERN = /^arn:aws[a-z-]*:logs:[a-z0-9-]+:\d{12}:log-group:([\w#./-]+)$/;
const LOG_GROUP_NAME_PATTERN = /^[\w#./-]+$/;
const ARN_PREFIX = 'arn:';
/** DescribeLogGroups ends its ARNs in ":*", which API Gateway does not accept. */
const ANY_STREAM_SUFFIX = ':*';
const REQUEST_ID_VARIABLES = ['$context.requestId', '$context.extendedRequestId'];

export function logGroupArn(logGroupName: string): string {
  return `arn:aws:logs:${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}:log-group:${logGroupName}`;
}

/** A log group name becomes its ARN; an ARN loses a trailing ":*". */
export function toDestinationArn(value: string): string {
  const trimmed = value.trim();
  if (!trimmed.startsWith(ARN_PREFIX)) return logGroupArn(trimmed);
  return trimmed.endsWith(ANY_STREAM_SUFFIX)
    ? trimmed.slice(0, -ANY_STREAM_SUFFIX.length)
    : trimmed;
}

export function logGroupNameFromArn(arn: string): string | null {
  return LOG_GROUP_ARN_PATTERN.exec(arn)?.[1] ?? null;
}

export interface AccessLogFormErrors {
  destination?: string;
  format?: string;
}

export function validateAccessLog(destination: string, format: string): AccessLogFormErrors {
  const errors: AccessLogFormErrors = {};
  const trimmed = destination.trim();
  if (!trimmed) {
    errors.destination = 'Choose a log group or enter its ARN.';
  } else if (
    trimmed.startsWith(ARN_PREFIX)
      ? logGroupNameFromArn(toDestinationArn(trimmed)) === null
      : !LOG_GROUP_NAME_PATTERN.test(trimmed)
  ) {
    errors.destination =
      'Enter a log group name or its ARN (arn:aws:logs:<region>:<account>:log-group:<name>).';
  }
  if (!format.trim()) {
    errors.format = 'Enter a log format.';
  } else if (!REQUEST_ID_VARIABLES.some((variable) => format.includes(variable))) {
    errors.format = 'The format must include $context.requestId or $context.extendedRequestId.';
  }
  return errors;
}
