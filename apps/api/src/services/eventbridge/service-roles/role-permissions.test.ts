import { describe, expect, it } from 'vitest';
import { ACCOUNT_ID, REGION } from '../eventbridge-test-context.js';
import { rolePermissions } from './role-permissions.js';

const QUEUE_ARN = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders`;
const FUNCTION_ARN = `arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:orders`;
const TASK_DEFINITION_ARN = `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:task-definition/orders:1`;
const NO_USAGE = {
  targetArns: [],
  sourceArns: [],
  taskDefinitionArns: [],
  logGroupArns: [],
  kmsKeyArns: [],
};

describe('rolePermissions', () => {
  it('should allow sending to each target once', () => {
    const statements = rolePermissions({
      ...NO_USAGE,
      targetArns: [QUEUE_ARN, FUNCTION_ARN, QUEUE_ARN],
    });

    expect(statements).toEqual([
      { Effect: 'Allow', Action: ['sqs:SendMessage'], Resource: QUEUE_ARN },
      {
        Effect: 'Allow',
        Action: ['lambda:InvokeFunction'],
        Resource: [FUNCTION_ARN, `${FUNCTION_ARN}:*`],
      },
    ]);
  });

  it('should allow reading from a source queue, not sending to it', () => {
    expect(rolePermissions({ ...NO_USAGE, sourceArns: [QUEUE_ARN] })).toEqual([
      {
        Effect: 'Allow',
        Action: ['sqs:ReceiveMessage', 'sqs:DeleteMessage', 'sqs:GetQueueAttributes'],
        Resource: QUEUE_ARN,
      },
    ]);
  });

  it('should turn a universal target into the IAM action of its operation', () => {
    const statements = rolePermissions({
      ...NO_USAGE,
      targetArns: ['arn:aws:scheduler:::aws-sdk:dynamodb:putItem'],
    });

    expect(statements).toEqual([{ Effect: 'Allow', Action: ['dynamodb:PutItem'], Resource: '*' }]);
  });

  it('should let an ECS target pass roles to ECS tasks only', () => {
    const statements = rolePermissions({
      ...NO_USAGE,
      targetArns: [`arn:aws:ecs:${REGION}:${ACCOUNT_ID}:cluster/main`],
      taskDefinitionArns: [TASK_DEFINITION_ARN],
    });

    expect(statements).toEqual([
      { Effect: 'Allow', Action: ['ecs:RunTask'], Resource: [TASK_DEFINITION_ARN] },
      {
        Effect: 'Allow',
        Action: ['iam:PassRole'],
        Resource: '*',
        Condition: { StringLike: { 'iam:PassedToService': 'ecs-tasks.amazonaws.com' } },
      },
    ]);
  });

  it('should let an ECS target run every revision of a task definition named without one', () => {
    const familyArn = TASK_DEFINITION_ARN.replace(/:\d+$/, '');

    const statements = rolePermissions({
      ...NO_USAGE,
      targetArns: [`arn:aws:ecs:${REGION}:${ACCOUNT_ID}:cluster/main`],
      taskDefinitionArns: [familyArn],
    });

    expect(statements[0]).toEqual({
      Effect: 'Allow',
      Action: ['ecs:RunTask'],
      Resource: [familyArn, `${familyArn}:*`],
    });
  });

  it('should give no permission for an ARN it does not know', () => {
    expect(
      rolePermissions({
        ...NO_USAGE,
        targetArns: ['arn:aws:redshift:::x', 'arn:aws:scheduler:::x'],
      }),
    ).toEqual([]);
  });

  it('should allow writing to the streams of a log group and using a key', () => {
    const logGroupArn = `arn:aws:logs:${REGION}:${ACCOUNT_ID}:log-group:/aws/vendedlogs/pipes/a`;
    const keyArn = `arn:aws:kms:${REGION}:${ACCOUNT_ID}:key/1`;

    const statements = rolePermissions({
      ...NO_USAGE,
      logGroupArns: [logGroupArn],
      kmsKeyArns: [keyArn],
    });

    expect(statements).toEqual([
      {
        Effect: 'Allow',
        Action: ['logs:CreateLogStream', 'logs:PutLogEvents'],
        Resource: `${logGroupArn}:*`,
      },
      {
        Effect: 'Allow',
        Action: ['kms:Decrypt', 'kms:DescribeKey', 'kms:GenerateDataKey'],
        Resource: keyArn,
      },
    ]);
  });
});
