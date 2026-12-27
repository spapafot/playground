import type { PermissionStatement } from '../../shared/service-role.js';
import { type TargetKind, targetKindFromArn } from '../targets/target-kind.js';

const AWS_SDK_PREFIX = 'arn:aws:scheduler:::aws-sdk:';
const TASK_DEFINITION_REVISION_PATTERN = /:task-definition\/[^:]+:/;

export interface RoleUsage {
  /** What the role sends to: rule, schedule and pipe targets, and dead-letter queues. */
  targetArns: string[];
  /** What a pipe reads from. */
  sourceArns: string[];
  /** The task definitions an ECS target runs. */
  taskDefinitionArns: string[];
  /** The log groups a pipe writes its execution log to. */
  logGroupArns: string[];
  /** The customer managed keys that encrypt the schedule or the pipe. */
  kmsKeyArns: string[];
}

const TARGET_ACTIONS: Partial<Record<TargetKind, string[]>> = {
  sqs: ['sqs:SendMessage'],
  sns: ['sns:Publish'],
  events: ['events:PutEvents'],
  'api-destination': ['events:InvokeApiDestination'],
  states: ['states:StartExecution', 'states:StartSyncExecution'],
  kinesis: ['kinesis:PutRecord', 'kinesis:PutRecords'],
  firehose: ['firehose:PutRecord', 'firehose:PutRecordBatch'],
  'execute-api': ['execute-api:Invoke'],
  codebuild: ['codebuild:StartBuild'],
  codepipeline: ['codepipeline:StartPipelineExecution'],
  glue: ['glue:notifyEvent'],
};

const SOURCE_ACTIONS: Record<string, string[]> = {
  sqs: ['sqs:ReceiveMessage', 'sqs:DeleteMessage', 'sqs:GetQueueAttributes'],
  kinesis: [
    'kinesis:DescribeStream',
    'kinesis:DescribeStreamSummary',
    'kinesis:GetRecords',
    'kinesis:GetShardIterator',
    'kinesis:ListShards',
  ],
  dynamodb: [
    'dynamodb:DescribeStream',
    'dynamodb:GetRecords',
    'dynamodb:GetShardIterator',
    'dynamodb:ListStreams',
  ],
};

const LOG_ACTIONS = ['logs:CreateLogStream', 'logs:PutLogEvents'];
const KMS_ACTIONS = ['kms:Decrypt', 'kms:DescribeKey', 'kms:GenerateDataKey'];

function allow(action: string[], resource: string | string[]): PermissionStatement {
  return { Effect: 'Allow', Action: action, Resource: resource };
}

/** "arn:aws:scheduler:::aws-sdk:sqs:sendMessage" needs the IAM action "sqs:SendMessage". */
function awsSdkAction(arn: string): string | null {
  const [service, operation] = arn.slice(AWS_SDK_PREFIX.length).split(':');
  if (!arn.startsWith(AWS_SDK_PREFIX) || !service || !operation) return null;
  return `${service}:${operation.charAt(0).toUpperCase()}${operation.slice(1)}`;
}

function targetStatement(arn: string): PermissionStatement | null {
  const kind = targetKindFromArn(arn);
  // An ARN with a version or alias needs its own entry next to the function's ARN
  if (kind === 'lambda') return allow(['lambda:InvokeFunction'], [arn, `${arn}:*`]);
  // Writing addresses the streams of the group, and a run names the version of the runbook
  if (kind === 'logs') return allow(LOG_ACTIONS, `${arn}:*`);
  if (kind === 'ssm') return allow(['ssm:StartAutomationExecution'], `${arn}:*`);
  if (kind === 'aws-sdk') {
    const action = awsSdkAction(arn);
    // The resource is inside the input, which the role cannot name
    return action ? allow([action], '*') : null;
  }
  const actions = TARGET_ACTIONS[kind];
  return actions ? allow(actions, arn) : null;
}

/**
 * An ARN without a revision means the latest one. ECS checks the permission on the revision that it
 * runs, so the role gets every revision of the family.
 */
function taskDefinitionResources(arn: string): string[] {
  return TASK_DEFINITION_REVISION_PATTERN.test(arn) ? [arn] : [arn, `${arn}:*`];
}

/** Like the console's role for ECS: run the task definition, and hand its roles to ECS only. */
function taskStatements(taskDefinitionArns: string[]): PermissionStatement[] {
  if (taskDefinitionArns.length === 0) return [];
  return [
    allow(['ecs:RunTask'], taskDefinitionArns.flatMap(taskDefinitionResources)),
    {
      ...allow(['iam:PassRole'], '*'),
      Condition: { StringLike: { 'iam:PassedToService': 'ecs-tasks.amazonaws.com' } },
    },
  ];
}

/** The permissions a new role needs, with no access beyond the named resources. */
export function rolePermissions({
  targetArns,
  sourceArns,
  taskDefinitionArns,
  logGroupArns,
  kmsKeyArns,
}: RoleUsage): PermissionStatement[] {
  const sources = [...new Set(sourceArns)].flatMap((arn) => {
    const actions = SOURCE_ACTIONS[arn.split(':')[2] ?? ''];
    return actions ? [allow(actions, arn)] : [];
  });
  const targets = [...new Set(targetArns)].flatMap((arn) => targetStatement(arn) ?? []);
  return [
    ...sources,
    ...targets,
    ...taskStatements([...new Set(taskDefinitionArns)]),
    // Writing addresses the streams of the group
    ...logGroupArns.map((arn) => allow(LOG_ACTIONS, `${arn}:*`)),
    ...kmsKeyArns.map((arn) => allow(KMS_ACTIONS, arn)),
  ];
}
