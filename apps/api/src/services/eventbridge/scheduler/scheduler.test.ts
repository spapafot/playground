import {
  CreateScheduleCommand,
  CreateScheduleGroupCommand,
  GetScheduleCommand,
  GetScheduleGroupCommand,
  ListSchedulesCommand,
  ListTagsForResourceCommand,
  SchedulerClient,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateScheduleCommand,
} from '@aws-sdk/client-scheduler';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_ID, createTestContext, REGION } from '../eventbridge-test-context.js';
import { createSchedulerRoutes } from './routes.js';

const QUEUE_ARN = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders`;
const ROLE_ARN = `arn:aws:iam::${ACCOUNT_ID}:role/scheduler`;
const SCHEDULE_ARN = `arn:aws:scheduler:${REGION}:${ACCOUNT_ID}:schedule/default/nightly`;
const GROUP_ARN = `arn:aws:scheduler:${REGION}:${ACCOUNT_ID}:schedule-group/reports`;

const TARGET = {
  arn: QUEUE_ARN,
  roleArn: ROLE_ARN,
  maximumRetryAttempts: 2,
  maximumEventAgeInSeconds: 3600,
};

const SCHEDULE = {
  name: 'nightly',
  groupName: 'default',
  scheduleExpression: 'cron(0 2 * * ? *)',
  timeZone: 'Europe/Athens',
  flexibleWindowMinutes: 15,
  state: 'ENABLED',
  actionAfterCompletion: 'NONE',
  target: TARGET,
};

/** TARGET as the service answers it. */
const STORED_TARGET = {
  Arn: QUEUE_ARN,
  RoleArn: ROLE_ARN,
  RetryPolicy: { MaximumRetryAttempts: 2, MaximumEventAgeInSeconds: 3600 },
};

const schedulerMock = mockClient(SchedulerClient);
const routes = createSchedulerRoutes(createTestContext());
routes.onError((error) => Response.json({ error: error.name }, { status: 409 }));

function send(method: string, path: string, body?: unknown) {
  return routes.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  schedulerMock.reset();
});

describe('schedules', () => {
  it('should list the schedules of one group when the query names it', async () => {
    // Arrange
    schedulerMock.on(ListSchedulesCommand).resolves({
      Schedules: [
        {
          Arn: SCHEDULE_ARN,
          Name: 'nightly',
          GroupName: 'default',
          State: 'DISABLED',
          Target: { Arn: QUEUE_ARN },
        },
      ],
    });

    // Act
    const response = await routes.request('/schedules?group=default');

    // Assert
    expect(await response.json()).toEqual({
      schedules: [
        {
          name: 'nightly',
          groupName: 'default',
          arn: SCHEDULE_ARN,
          state: 'DISABLED',
          targetArn: QUEUE_ARN,
          targetKind: 'sqs',
          createdAt: null,
          modifiedAt: null,
        },
      ],
    });
    expect(schedulerMock.commandCalls(ListSchedulesCommand)[0]?.args[0].input.GroupName).toBe(
      'default',
    );
  });

  it('should create a schedule with its window, dates and retry policy', async () => {
    schedulerMock.on(CreateScheduleCommand).resolves({ ScheduleArn: SCHEDULE_ARN });

    const response = await send('POST', '/schedules', {
      ...SCHEDULE,
      startAt: '2026-12-20T00:00:00Z',
      target: { ...TARGET, input: 'hello', deadLetterQueueArn: `${QUEUE_ARN}-dlq` },
    });

    expect(response.status).toBe(201);
    expect(schedulerMock.commandCalls(CreateScheduleCommand)[0]?.args[0].input).toMatchObject({
      Name: 'nightly',
      ScheduleExpressionTimezone: 'Europe/Athens',
      StartDate: new Date('2026-12-20T00:00:00Z'),
      EndDate: undefined,
      FlexibleTimeWindow: { Mode: 'FLEXIBLE', MaximumWindowInMinutes: 15 },
      Target: {
        Arn: QUEUE_ARN,
        RoleArn: ROLE_ARN,
        Input: 'hello',
        RetryPolicy: { MaximumRetryAttempts: 2, MaximumEventAgeInSeconds: 3600 },
        DeadLetterConfig: { Arn: `${QUEUE_ARN}-dlq` },
      },
    });
  });

  it.each([
    ['an alias name', 'alias/orders', `arn:aws:kms:${REGION}:${ACCOUNT_ID}:alias/orders`],
    ['a key ID', '1234abcd-12ab', `arn:aws:kms:${REGION}:${ACCOUNT_ID}:key/1234abcd-12ab`],
    [
      'a key ARN',
      `arn:aws:kms:${REGION}:${ACCOUNT_ID}:key/1234abcd-12ab`,
      `arn:aws:kms:${REGION}:${ACCOUNT_ID}:key/1234abcd-12ab`,
    ],
  ])('should send %s as the ARN Scheduler takes', async (_case, kmsKeyArn, expected) => {
    schedulerMock.on(CreateScheduleCommand).resolves({ ScheduleArn: SCHEDULE_ARN });

    const response = await send('POST', '/schedules', { ...SCHEDULE, kmsKeyArn });

    expect(response.status).toBe(201);
    expect(schedulerMock.commandCalls(CreateScheduleCommand)[0]?.args[0].input.KmsKeyArn).toBe(
      expected,
    );
  });

  it.each([
    ['a FIFO queue without a message group ID', { arn: `${QUEUE_ARN}.fifo` }],
    [
      'a stream without a partition key',
      { arn: `arn:aws:kinesis:${REGION}:${ACCOUNT_ID}:stream/a` },
    ],
    ['a cluster without a task', { arn: `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:cluster/a` }],
    [
      'a bus whose detail is not a JSON object',
      {
        arn: `arn:aws:events:${REGION}:${ACCOUNT_ID}:event-bus/a`,
        event: { source: 'shop', detailType: 'Order' },
        input: 'hello',
      },
    ],
  ])('should refuse %s', async (_case, target) => {
    const response = await send('POST', '/schedules', {
      ...SCHEDULE,
      target: { ...TARGET, ...target },
    });

    expect(response.status).toBe(400);
    expect(schedulerMock.commandCalls(CreateScheduleCommand)).toHaveLength(0);
  });

  it('should keep the target settings the form does not know when a schedule is edited', async () => {
    // Arrange
    const clusterArn = `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:cluster/main`;
    schedulerMock.on(GetScheduleCommand).resolves({
      Target: {
        Arn: clusterArn,
        RoleArn: ROLE_ARN,
        DeadLetterConfig: { Arn: QUEUE_ARN },
        EcsParameters: { TaskDefinitionArn: 'arn:aws:ecs:old', PlatformVersion: '1.4.0' },
      },
    });
    schedulerMock.on(UpdateScheduleCommand).resolves({ ScheduleArn: SCHEDULE_ARN });

    // Act
    const response = await send('PUT', '/schedules/default/nightly', {
      ...SCHEDULE,
      target: {
        ...TARGET,
        arn: clusterArn,
        ecsTask: {
          taskDefinitionArn: 'arn:aws:ecs:new',
          taskCount: 2,
          launchType: 'FARGATE',
          subnets: ['subnet-1'],
          securityGroups: [],
          assignPublicIp: false,
        },
      },
    });

    // Assert
    expect(response.status).toBe(200);
    const target = schedulerMock.commandCalls(UpdateScheduleCommand)[0]?.args[0].input.Target;
    expect(target?.EcsParameters).toMatchObject({
      TaskDefinitionArn: 'arn:aws:ecs:new',
      TaskCount: 2,
      PlatformVersion: '1.4.0',
    });
    expect(target?.DeadLetterConfig).toBeUndefined();
  });

  it.each([
    ['the input was changed elsewhere', { Arn: QUEUE_ARN, Input: 'elsewhere' }],
    ['the schedule has another target by now', { Arn: `${QUEUE_ARN}-two`, Input: 'before' }],
  ])('should refuse a new input when %s', async (_case, target) => {
    // Arrange
    schedulerMock
      .on(GetScheduleCommand)
      .resolves({ Name: 'nightly', Target: { ...target, RoleArn: ROLE_ARN } });
    const loaded = { ...SCHEDULE, target: { ...TARGET, input: 'before' } };

    // Act
    const response = await send('PUT', '/schedules/default/nightly', {
      ...loaded,
      target: { ...TARGET, input: 'after' },
      loaded,
    });

    // Assert
    expect(await response.json()).toEqual({ error: 'ChangedSinceOpened' });
    expect(schedulerMock.commandCalls(UpdateScheduleCommand)).toHaveLength(0);
  });

  it('should keep what was changed elsewhere since the form was opened', async () => {
    // Arrange: meanwhile the schedule was disabled and got another target
    const elsewhere = {
      Arn: `${QUEUE_ARN}-elsewhere`,
      RoleArn: ROLE_ARN,
      Input: 'elsewhere',
      RetryPolicy: { MaximumRetryAttempts: 9, MaximumEventAgeInSeconds: 3600 },
      DeadLetterConfig: { Arn: `${QUEUE_ARN}-dlq` },
    };
    schedulerMock.on(GetScheduleCommand).resolves({
      Name: 'nightly',
      GroupName: 'default',
      Description: 'Elsewhere',
      ScheduleExpression: 'cron(0 2 * * ? *)',
      ScheduleExpressionTimezone: 'Europe/Athens',
      StartDate: new Date('2026-12-20T00:00:00Z'),
      FlexibleTimeWindow: { Mode: 'FLEXIBLE', MaximumWindowInMinutes: 15 },
      State: 'DISABLED',
      ActionAfterCompletion: 'NONE',
      Target: elsewhere,
    });
    schedulerMock.on(UpdateScheduleCommand).resolves({ ScheduleArn: SCHEDULE_ARN });
    const loaded = {
      ...SCHEDULE,
      description: 'Before',
      startAt: '2026-12-20T00:00:00.000Z',
    };

    // Act
    const response = await send('PUT', '/schedules/default/nightly', {
      ...loaded,
      timeZone: 'UTC',
      startAt: undefined,
      loaded,
    });

    // Assert
    expect(response.status).toBe(200);
    expect(schedulerMock.commandCalls(UpdateScheduleCommand)[0]?.args[0].input).toEqual({
      Name: 'nightly',
      GroupName: 'default',
      Description: 'Elsewhere',
      ScheduleExpression: 'cron(0 2 * * ? *)',
      ScheduleExpressionTimezone: 'UTC',
      FlexibleTimeWindow: { Mode: 'FLEXIBLE', MaximumWindowInMinutes: 15 },
      State: 'DISABLED',
      ActionAfterCompletion: 'NONE',
      Target: elsewhere,
    });
  });

  it.each([
    [
      'another hour',
      'the time zone',
      { scheduleExpression: 'cron(0 8 * * ? *)' },
      { ScheduleExpressionTimezone: 'UTC' },
    ],
    [
      'an end',
      'the start',
      { endAt: '2027-02-10T00:00:00.000Z' },
      { StartDate: new Date('2027-02-20T00:00:00Z') },
    ],
    [
      'another target',
      'its retry policy',
      { target: { ...TARGET, arn: `${QUEUE_ARN}-two` } },
      { Target: { ...STORED_TARGET, RetryPolicy: { MaximumRetryAttempts: 9 } } },
    ],
    [
      'another target',
      'its role',
      { target: { ...TARGET, arn: `${QUEUE_ARN}-two` } },
      { Target: { ...STORED_TARGET, RoleArn: `${ROLE_ARN}-elsewhere` } },
    ],
    [
      'another input',
      'the target',
      { target: { ...TARGET, input: 'mine' } },
      { Target: { ...STORED_TARGET, Arn: `${QUEUE_ARN}-two` } },
    ],
  ])('should refuse %s when %s was changed elsewhere', async (_edit, _field, edit, elsewhere) => {
    // Arrange
    schedulerMock.on(GetScheduleCommand).resolves({
      ScheduleExpression: SCHEDULE.scheduleExpression,
      ScheduleExpressionTimezone: SCHEDULE.timeZone,
      Target: STORED_TARGET,
      ...elsewhere,
    });

    // Act
    const response = await send('PUT', '/schedules/default/nightly', {
      ...SCHEDULE,
      ...edit,
      loaded: SCHEDULE,
    });

    // Assert
    expect(await response.json()).toEqual({ error: 'ChangedSinceOpened' });
    expect(schedulerMock.commandCalls(UpdateScheduleCommand)).toHaveLength(0);
  });

  it('should save another target as sent, without the settings of the old one', async () => {
    // Arrange
    const streamArn = `arn:aws:kinesis:${REGION}:${ACCOUNT_ID}:stream/orders`;
    schedulerMock.on(GetScheduleCommand).resolves({
      Target: {
        Arn: `${QUEUE_ARN}.fifo`,
        RoleArn: ROLE_ARN,
        SqsParameters: { MessageGroupId: 'before' },
        RetryPolicy: { MaximumRetryAttempts: 2, MaximumEventAgeInSeconds: 3600 },
      },
    });
    schedulerMock.on(UpdateScheduleCommand).resolves({ ScheduleArn: SCHEDULE_ARN });
    const loaded = {
      ...SCHEDULE,
      target: { ...TARGET, arn: `${QUEUE_ARN}.fifo`, sqsMessageGroupId: 'before' },
    };

    // Act
    const response = await send('PUT', '/schedules/default/nightly', {
      ...SCHEDULE,
      target: { ...TARGET, arn: streamArn, kinesisPartitionKey: 'key' },
      loaded,
    });

    // Assert
    expect(response.status).toBe(200);
    const { Target } = schedulerMock.commandCalls(UpdateScheduleCommand)[0]?.args[0].input ?? {};
    expect(Target).toMatchObject({
      Arn: streamArn,
      KinesisParameters: { PartitionKey: 'key' },
      RetryPolicy: { MaximumRetryAttempts: 2, MaximumEventAgeInSeconds: 3600 },
    });
    expect(Target?.SqsParameters).toBeUndefined();
  });

  it('should keep every other setting when a schedule is disabled', async () => {
    // Arrange
    const target = {
      Arn: 'arn:aws:sagemaker:us-east-1:000000000000:pipeline/train',
      RoleArn: ROLE_ARN,
      SageMakerPipelineParameters: { PipelineParameterList: [{ Name: 'a', Value: 'b' }] },
    };
    schedulerMock.on(GetScheduleCommand).resolves({
      Name: 'nightly',
      GroupName: 'default',
      ScheduleExpression: 'rate(1 hour)',
      FlexibleTimeWindow: { Mode: 'OFF' },
      KmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/1',
      State: 'ENABLED',
      Target: target,
    });
    schedulerMock.on(UpdateScheduleCommand).resolves({});

    // Act
    const response = await routes.request('/schedules/default/nightly/disable', { method: 'POST' });

    // Assert
    expect(response.status).toBe(204);
    expect(schedulerMock.commandCalls(UpdateScheduleCommand)[0]?.args[0].input).toMatchObject({
      State: 'DISABLED',
      KmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/1',
      Target: target,
    });
  });
});

describe('schedule groups', () => {
  it('should create a group without tags when none were given', async () => {
    schedulerMock.on(CreateScheduleGroupCommand).resolves({ ScheduleGroupArn: GROUP_ARN });

    const response = await send('POST', '/schedule-groups', { name: 'reports' });

    expect(response.status).toBe(201);
    expect(schedulerMock.commandCalls(CreateScheduleGroupCommand)[0]?.args[0].input).toEqual({
      Name: 'reports',
      Tags: undefined,
    });
  });

  it.each([
    ['POST', '/schedule-groups', { name: 'reports', tags: { stage: '' } }],
    ['PUT', '/schedule-groups/reports/tags', { tags: { stage: '' } }],
  ])('should refuse a tag without a value on %s %s', async (method, path, body) => {
    const response = await send(method, path, body);

    expect(response.status).toBe(400);
    expect(await response.text()).toContain('Every tag of a schedule group needs a value.');
    expect(schedulerMock.calls()).toHaveLength(0);
  });

  it('should replace the tags of a group', async () => {
    // Arrange
    schedulerMock.on(GetScheduleGroupCommand).resolves({ Name: 'reports', Arn: GROUP_ARN });
    schedulerMock
      .on(ListTagsForResourceCommand)
      .resolves({ Tags: [{ Key: 'team', Value: 'data' }] });
    schedulerMock.on(UntagResourceCommand).resolves({});
    schedulerMock.on(TagResourceCommand).resolves({});

    // Act
    await send('PUT', '/schedule-groups/reports/tags', { tags: { stage: 'test' } });

    // Assert
    expect(schedulerMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      ResourceArn: GROUP_ARN,
      TagKeys: ['team'],
    });
    expect(schedulerMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      ResourceArn: GROUP_ARN,
      Tags: [{ Key: 'stage', Value: 'test' }],
    });
  });
});
