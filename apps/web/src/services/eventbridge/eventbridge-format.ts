import type { RuleType, TargetKind } from './eventbridge-types';

const JSON_INDENT = 2;

/** "Scheduled Standard" is the console's own label for schedule rules. */
export function formatRuleType(type: RuleType): string {
  return type === 'Scheduled' ? 'Scheduled Standard' : 'Standard';
}

export const TARGET_KIND_LABELS: Record<TargetKind, string> = {
  sqs: 'SQS queue',
  sns: 'SNS topic',
  lambda: 'Lambda function',
  events: 'EventBridge event bus',
  'api-destination': 'EventBridge API destination',
  states: 'Step Functions state machine',
  kinesis: 'Kinesis data stream',
  firehose: 'Data Firehose stream',
  ecs: 'ECS task',
  logs: 'CloudWatch log group',
  'execute-api': 'API Gateway',
  codebuild: 'CodeBuild project',
  codepipeline: 'CodePipeline',
  glue: 'Glue workflow',
  ssm: 'Systems Manager Automation',
  'aws-sdk': 'AWS API',
  other: 'Other',
};

const LOG_GROUP_PREFIX = 'log-group:';
// "api-destination/<name>/<id>" and "connection/<name>/<id>" end in an ID, not the name
const NAME_THEN_ID_PATTERN = /^(?:api-destination|connection)\/([^/]+)\//;
const TABLE_STREAM_PATTERN = /^table\/([^/]+)\/stream\//;

/**
 * The resource name a target ARN points at: the queue, topic, function or bus name.
 * Lambda ARNs can end in a version or alias, so the name is the segment after "function".
 * A table stream is known by its table: its own name is only a timestamp. Log group names and
 * API paths hold slashes of their own. API destinations and connections end in an ID.
 */
export function resourceNameFromArn(arn: string): string {
  const segments = arn.split(':');
  if (segments[2] === 'lambda') {
    const functionIndex = segments.indexOf('function');
    return functionIndex >= 0 ? (segments[functionIndex + 1] ?? arn) : arn;
  }
  const resource = segments.slice(5).join(':');
  if (!resource) return arn;
  if (segments[2] === 'execute-api') return resource;
  if (resource.startsWith(LOG_GROUP_PREFIX)) {
    return resource.slice(LOG_GROUP_PREFIX.length).replace(/:\*$/, '');
  }
  const tableName = TABLE_STREAM_PATTERN.exec(resource)?.[1];
  if (tableName) return tableName;
  const namedResource = NAME_THEN_ID_PATTERN.exec(resource)?.[1];
  if (namedResource) return namedResource;
  return resource.slice(resource.lastIndexOf('/') + 1);
}

/** The account segment of an ARN, for example the one of a bus. */
export function accountIdFromArn(arn: string): string | undefined {
  return arn.split(':')[4] || undefined;
}

export function prettyPrintJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, JSON_INDENT);
  } catch {
    return text;
  }
}

export function isFifoQueueName(queueName: string): boolean {
  return queueName.endsWith('.fifo');
}
