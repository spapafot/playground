import { describe, expect, it } from 'vitest';

import {
  buildScheduleTarget,
  EMPTY_SCHEDULE_TARGET,
  scheduleTargetToDraft,
  validateScheduleTarget,
} from './schedule-target-model';
import type { ScheduleTarget } from './scheduler-types';

const ARN_PREFIX = 'arn:aws';
const ACCOUNT = 'us-east-1:000000000000';

describe('buildScheduleTarget', () => {
  it('should make the ARN of an AWS API target from its service and operation', () => {
    const draft = {
      ...EMPTY_SCHEDULE_TARGET,
      kind: 'aws-sdk' as const,
      apiService: 'sqs',
      apiOperation: 'purgeQueue',
      input: '{"QueueUrl":"url"}',
    };

    const target = buildScheduleTarget(draft);

    expect(target).toEqual({
      arn: 'arn:aws:scheduler:::aws-sdk:sqs:purgeQueue',
      input: '{"QueueUrl":"url"}',
    });
    expect(scheduleTargetToDraft({ ...target, kind: 'aws-sdk' } as ScheduleTarget)).toMatchObject({
      apiService: 'sqs',
      apiOperation: 'purgeQueue',
    });
  });

  it('should send only the settings of the chosen target type', () => {
    const draft = {
      ...EMPTY_SCHEDULE_TARGET,
      kind: 'sqs' as const,
      arn: `${ARN_PREFIX}:sqs:${ACCOUNT}:orders`,
      messageGroupId: 'left over from a FIFO queue',
      partitionKey: 'left over from a stream',
    };

    expect(buildScheduleTarget(draft)).toEqual({ arn: draft.arn });
  });

  it('should split the subnets and security groups of an ECS task', () => {
    const target = buildScheduleTarget({
      ...EMPTY_SCHEDULE_TARGET,
      kind: 'ecs',
      arn: `${ARN_PREFIX}:ecs:${ACCOUNT}:cluster/web`,
      ecsTask: {
        ...EMPTY_SCHEDULE_TARGET.ecsTask,
        taskDefinitionArn: `${ARN_PREFIX}:ecs:${ACCOUNT}:task-definition/web:1`,
        subnets: 'subnet-1, subnet-2,',
      },
    });

    expect(target.ecsTask).toMatchObject({
      taskCount: 1,
      subnets: ['subnet-1', 'subnet-2'],
      securityGroups: [],
    });
  });
});

describe('validateScheduleTarget', () => {
  it('should need a message group ID for a FIFO queue only', () => {
    const queue = {
      ...EMPTY_SCHEDULE_TARGET,
      kind: 'sqs' as const,
      arn: `${ARN_PREFIX}:sqs:${ACCOUNT}:orders`,
    };

    expect(validateScheduleTarget(queue)).toEqual({});
    expect(validateScheduleTarget({ ...queue, arn: `${queue.arn}.fifo` })).toHaveProperty(
      'messageGroupId',
    );
  });

  it('should ask for the source, detail type and detail of an event', () => {
    const errors = validateScheduleTarget({
      ...EMPTY_SCHEDULE_TARGET,
      kind: 'events',
      arn: `${ARN_PREFIX}:events:${ACCOUNT}:event-bus/default`,
      eventSource: 'aws.orders',
    });

    expect(Object.keys(errors).sort()).toEqual(['eventDetailType', 'eventSource', 'input']);
  });

  it('should reject an input that is not JSON for a Lambda function but not for a queue', () => {
    const draft = { ...EMPTY_SCHEDULE_TARGET, input: 'plain text' };

    expect(
      validateScheduleTarget({
        ...draft,
        kind: 'lambda',
        arn: `${ARN_PREFIX}:lambda:${ACCOUNT}:function:run`,
      }),
    ).toHaveProperty('input');
    expect(
      validateScheduleTarget({ ...draft, kind: 'sqs', arn: `${ARN_PREFIX}:sqs:${ACCOUNT}:orders` }),
    ).toEqual({});
  });
});
