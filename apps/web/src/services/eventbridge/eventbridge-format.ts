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
