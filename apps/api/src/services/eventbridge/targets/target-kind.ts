export type TargetKind =
  | 'sqs'
  | 'sns'
  | 'lambda'
  | 'events'
  | 'api-destination'
  | 'states'
  | 'kinesis'
  | 'firehose'
  | 'ecs'
  | 'logs'
  | 'execute-api'
  | 'codebuild'
  | 'codepipeline'
  | 'glue'
  | 'ssm'
  | 'aws-sdk'
  | 'other';

const FIFO_SUFFIX = '.fifo';
const API_DESTINATION_PREFIX = 'api-destination/';
const SERVICE_SEGMENT = 2;
const RESOURCE_SEGMENT = 5;

/** The services whose ARNs stand for one kind of target each. */
const KINDS_BY_SERVICE: Record<string, TargetKind> = {
  sqs: 'sqs',
  sns: 'sns',
  lambda: 'lambda',
  states: 'states',
  kinesis: 'kinesis',
  firehose: 'firehose',
  ecs: 'ecs',
  logs: 'logs',
  'execute-api': 'execute-api',
  codebuild: 'codebuild',
  codepipeline: 'codepipeline',
  glue: 'glue',
  ssm: 'ssm',
  // The "universal targets" of EventBridge Scheduler: arn:aws:scheduler:::aws-sdk:sqs:sendMessage
  scheduler: 'aws-sdk',
};

/** The service segment of an ARN decides how the console labels and links a target. */
export function targetKindFromArn(arn: string): TargetKind {
  const segments = arn.split(':');
  const service = segments[SERVICE_SEGMENT] ?? '';
  if (service === 'events') {
    const resource = segments[RESOURCE_SEGMENT] ?? '';
    return resource.startsWith(API_DESTINATION_PREFIX) ? 'api-destination' : 'events';
  }
  return KINDS_BY_SERVICE[service] ?? 'other';
}

export function isFifoQueueArn(arn: string): boolean {
  return targetKindFromArn(arn) === 'sqs' && arn.endsWith(FIFO_SUFFIX);
}
