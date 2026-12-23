import {
  DescribeClustersCommand,
  DescribeTaskDefinitionCommand,
  ECSClient,
} from '@aws-sdk/client-ecs';
import {
  DeleteRuleCommand,
  DescribeRuleCommand,
  EventBridgeClient,
  ListRuleNamesByTargetCommand,
  ListTagsForResourceCommand,
  ListTargetsByRuleCommand,
  PutRuleCommand,
  PutTargetsCommand,
  RemoveTargetsCommand,
  type Target,
} from '@aws-sdk/client-eventbridge';
import {
  AttachRolePolicyCommand,
  CreateRoleCommand,
  DeleteRoleCommand,
  DetachRolePolicyCommand,
  GetRoleCommand,
  IAMClient,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestEcsContext, ecsError, withApiErrors } from '../ecs-test-context.js';
import { createScheduledTasksRoutes } from './routes.js';

const ecsMock = mockClient(ECSClient);
const eventsMock = mockClient(EventBridgeClient);
const iamMock = mockClient(IAMClient);

const LIST_PATH = '/clusters/prod/scheduled-tasks';
const RULE_PATH = `${LIST_PATH}/nightly`;
const ARN_PREFIX = 'arn:aws:ecs:us-east-1:000000000000';
const CLUSTER_ARN = `${ARN_PREFIX}:cluster/prod`;
const TASK_DEFINITION_ARN = `${ARN_PREFIX}:task-definition/report:3`;
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:audit';
const RULE_ARN = 'arn:aws:events:us-east-1:000000000000:rule/nightly';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/ecsEventsRole';
const OTHER_ROLE_ARN = 'arn:aws:iam::000000000000:role/reports';
const SCHEDULE = 'cron(0 2 * * ? *)';
const NETWORK = { subnets: ['subnet-1'], securityGroups: ['sg-1'], assignPublicIp: true };
const BODY = {
  ruleName: 'nightly',
  description: 'Reports',
  scheduleExpression: SCHEDULE,
  taskDefinition: 'report:3',
  taskCount: 2,
  network: NETWORK,
  containerOverrides: [{ name: 'app', command: ['run', 'all'] }],
};
const UPDATE_BODY = { ...BODY, ruleName: undefined };

const CLUSTER_TARGET: Target = {
  Id: 'Target1',
  Arn: CLUSTER_ARN,
  RoleArn: ROLE_ARN,
  Input: JSON.stringify({ containerOverrides: [{ name: 'app', command: ['run'], cpu: 128 }] }),
  EcsParameters: {
    TaskDefinitionArn: TASK_DEFINITION_ARN,
    TaskCount: 1,
    LaunchType: 'FARGATE',
    NetworkConfiguration: {
      awsvpcConfiguration: {
        Subnets: ['subnet-1'],
        SecurityGroups: ['sg-1'],
        AssignPublicIp: 'ENABLED',
      },
    },
  },
};

function mockRule(targets: Target[], overrides: Record<string, unknown> = {}): void {
  eventsMock.on(DescribeRuleCommand).resolves({
    Name: 'nightly',
    Arn: RULE_ARN,
    State: 'ENABLED',
    ScheduleExpression: SCHEDULE,
    ...overrides,
  });
  eventsMock.on(ListTargetsByRuleCommand).resolves({ Targets: targets });
}

/** No rule until PutRule has made it, as the create sees it. */
function mockNewRule(): void {
  mockRule([CLUSTER_TARGET]);
  eventsMock
    .on(DescribeRuleCommand)
    .rejectsOnce(ecsError('ResourceNotFoundException'))
    .resolves({ Name: 'nightly', Arn: RULE_ARN, State: 'ENABLED', ScheduleExpression: SCHEDULE });
}

function putTargets(): Target[] {
  return eventsMock.commandCalls(PutTargetsCommand)[0]?.args[0].input.Targets ?? [];
}

describe('ECS scheduled task routes', () => {
  const routes = withApiErrors(createScheduledTasksRoutes(createTestEcsContext()));

  beforeEach(() => {
    ecsMock.reset();
    eventsMock.reset();
    iamMock.reset();
    ecsMock.on(DescribeClustersCommand).resolves({
      clusters: [{ clusterArn: CLUSTER_ARN, clusterName: 'prod', status: 'ACTIVE' }],
    });
    ecsMock.on(DescribeTaskDefinitionCommand).resolves({
      taskDefinition: {
        taskDefinitionArn: TASK_DEFINITION_ARN,
        networkMode: 'awsvpc',
        containerDefinitions: [{ name: 'app' }, { name: 'proxy' }],
      },
    });
    eventsMock.on(PutRuleCommand).resolves({ RuleArn: RULE_ARN });
    eventsMock.on(PutTargetsCommand).resolves({ FailedEntryCount: 0 });
    eventsMock.on(RemoveTargetsCommand).resolves({ FailedEntryCount: 0 });
    eventsMock.on(DeleteRuleCommand).resolves({});
    eventsMock.on(ListTagsForResourceCommand).resolves({ Tags: [] });
    iamMock.on(GetRoleCommand).resolves({ Role: { Arn: ROLE_ARN } as never });
  });

  describe('GET /clusters/:cluster/scheduled-tasks', () => {
    it('should list the schedules of every page that run tasks on the cluster', async () => {
      // Arrange
      eventsMock
        .on(ListRuleNamesByTargetCommand, { TargetArn: CLUSTER_ARN, NextToken: undefined })
        .resolves({ RuleNames: ['on-event'], NextToken: 'more' });
      eventsMock
        .on(ListRuleNamesByTargetCommand, { TargetArn: CLUSTER_ARN, NextToken: 'more' })
        .resolves({ RuleNames: ['nightly'] });
      mockRule([{ Id: 'Queue', Arn: QUEUE_ARN }, CLUSTER_TARGET]);
      eventsMock
        .on(DescribeRuleCommand, { Name: 'on-event' })
        .resolves({ Name: 'on-event', EventPattern: '{"source":["shop"]}' });

      // Act
      const response = await callRoute(routes, LIST_PATH);

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          scheduledTasks: [
            {
              ruleName: 'nightly',
              ruleArn: RULE_ARN,
              description: null,
              state: 'ENABLED',
              scheduleExpression: SCHEDULE,
              taskDefinition: 'report:3',
              taskCount: 1,
              launchType: 'FARGATE',
              network: NETWORK,
              roleArn: ROLE_ARN,
              containerOverrides: [{ name: 'app', command: ['run'] }],
              otherTargetCount: 1,
            },
          ],
        },
      });
    });

    it('should leave out a rule that was deleted after it was listed', async () => {
      // Arrange
      eventsMock.on(ListRuleNamesByTargetCommand).resolves({ RuleNames: ['nightly'] });
      eventsMock.on(DescribeRuleCommand).rejects(ecsError('ResourceNotFoundException'));

      // Act
      const response = await callRoute(routes, LIST_PATH);

      // Assert
      expect(response).toEqual({ status: 200, body: { scheduledTasks: [] } });
    });

    it('should answer 404 when the cluster does not exist', async () => {
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [] });

      expect((await callRoute(routes, LIST_PATH)).status).toBe(404);
    });
  });

  describe('POST /clusters/:cluster/scheduled-tasks', () => {
    it('should create an enabled rule that runs the tasks as ecsEventsRole', async () => {
      // Arrange
      mockNewRule();

      // Act
      const response = await callRoute(routes, LIST_PATH, 'POST', BODY);

      // Assert
      expect(response).toMatchObject({
        status: 201,
        body: { scheduledTask: { ruleName: 'nightly' } },
      });
      expect(eventsMock.commandCalls(PutRuleCommand)[0]?.args[0].input).toMatchObject({
        Name: 'nightly',
        State: 'ENABLED',
        Description: 'Reports',
        ScheduleExpression: SCHEDULE,
      });
      expect(putTargets()).toMatchObject([
        {
          Arn: CLUSTER_ARN,
          RoleArn: ROLE_ARN,
          Input: '{"containerOverrides":[{"name":"app","command":["run","all"]}]}',
          EcsParameters: {
            TaskDefinitionArn: TASK_DEFINITION_ARN,
            TaskCount: 2,
            LaunchType: 'FARGATE',
            NetworkConfiguration: CLUSTER_TARGET.EcsParameters?.NetworkConfiguration,
          },
        },
      ]);
      expect(iamMock.commandCalls(CreateRoleCommand)).toHaveLength(0);
    });

    it('should make ecsEventsRole when the account has none', async () => {
      // Arrange
      mockNewRule();
      iamMock.on(GetRoleCommand).rejects(ecsError('NoSuchEntityException'));
      iamMock.on(CreateRoleCommand).resolves({ Role: { Arn: ROLE_ARN } as never });

      // Act
      const response = await callRoute(routes, LIST_PATH, 'POST', BODY);

      // Assert
      expect(response.status).toBe(201);
      expect(iamMock.commandCalls(AttachRolePolicyCommand)[0]?.args[0].input).toEqual({
        RoleName: 'ecsEventsRole',
        PolicyArn: 'arn:aws:iam::aws:policy/service-role/AmazonEC2ContainerServiceEventsRole',
      });
      expect(putTargets()[0]?.RoleArn).toBe(ROLE_ARN);
    });

    it('should leave neither the rule nor the new role behind when the target is refused', async () => {
      // Arrange
      mockNewRule();
      iamMock.on(GetRoleCommand).rejects(ecsError('NoSuchEntityException'));
      iamMock.on(CreateRoleCommand).resolves({ Role: { Arn: ROLE_ARN } as never });
      eventsMock.on(PutTargetsCommand).rejects(ecsError('ValidationException', 'Bad target.'));

      // Act
      const response = await callRoute(routes, LIST_PATH, 'POST', BODY);

      // Assert
      expect(response).toMatchObject({ status: 400, body: { error: { message: 'Bad target.' } } });
      expect(eventsMock.commandCalls(DeleteRuleCommand)).toHaveLength(1);
      expect(iamMock.commandCalls(DetachRolePolicyCommand)).toHaveLength(1);
      expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(1);
    });

    it('should answer 409 and keep the rule that has the name already', async () => {
      // Arrange
      mockRule([CLUSTER_TARGET]);

      // Act
      const response = await callRoute(routes, LIST_PATH, 'POST', BODY);

      // Assert
      expect(response.status).toBe(409);
      expect(eventsMock.commandCalls(PutRuleCommand)).toHaveLength(0);
      expect(eventsMock.commandCalls(DeleteRuleCommand)).toHaveLength(0);
    });

    it.each([
      ['a task definition with awsvpc gets no subnets', { network: undefined }],
      ['an override names an unknown container', { containerOverrides: [{ name: 'other' }] }],
      ['the rule name has a space', { ruleName: 'my rule' }],
      ['the schedule is no rate or cron expression', { scheduleExpression: 'every day' }],
      ['more than ten tasks are asked for', { taskCount: 11 }],
    ])('should answer 400 and create nothing when %s', async (_case, changes) => {
      // Act
      const response = await callRoute(routes, LIST_PATH, 'POST', { ...BODY, ...changes });

      // Assert
      expect(response.status).toBe(400);
      expect(eventsMock.commandCalls(PutRuleCommand)).toHaveLength(0);
    });
  });

  describe('GET /clusters/:cluster/scheduled-tasks/:rule', () => {
    it('should answer 404 when the rule runs nothing on the cluster', async () => {
      mockRule([{ Id: 'Queue', Arn: QUEUE_ARN }]);

      expect((await callRoute(routes, RULE_PATH)).status).toBe(404);
    });
  });

  describe('PUT /clusters/:cluster/scheduled-tasks/:rule', () => {
    it('should change the tasks and keep the state, other targets and other overrides', async () => {
      // Arrange
      mockRule([{ Id: 'Queue', Arn: QUEUE_ARN }, CLUSTER_TARGET], { State: 'DISABLED' });

      // Act
      const response = await callRoute(routes, RULE_PATH, 'PUT', {
        ...UPDATE_BODY,
        roleArn: OTHER_ROLE_ARN,
      });

      // Assert
      expect(response.status).toBe(200);
      expect(eventsMock.commandCalls(PutRuleCommand)[0]?.args[0].input.State).toBe('DISABLED');
      expect(eventsMock.commandCalls(RemoveTargetsCommand)).toHaveLength(0);
      expect(putTargets()).toMatchObject([
        {
          Id: 'Target1',
          RoleArn: OTHER_ROLE_ARN,
          Input: '{"containerOverrides":[{"name":"app","command":["run","all"],"cpu":128}]}',
          EcsParameters: { TaskCount: 2 },
        },
      ]);
    });

    it('should keep the capacity provider strategy and what else the form does not show', async () => {
      // Arrange
      const kept = {
        CapacityProviderStrategy: [{ capacityProvider: 'FARGATE_SPOT', weight: 1 }],
        PlatformVersion: '1.4.0',
        Group: 'reports',
        EnableExecuteCommand: true,
        PropagateTags: 'TASK_DEFINITION' as const,
        Tags: [{ Key: 'team', Value: 'data' }],
      };
      mockRule([
        {
          ...CLUSTER_TARGET,
          EcsParameters: {
            TaskDefinitionArn: TASK_DEFINITION_ARN,
            TaskCount: 1,
            NetworkConfiguration: CLUSTER_TARGET.EcsParameters?.NetworkConfiguration,
            ...kept,
          },
        },
      ]);

      // Act
      const response = await callRoute(routes, RULE_PATH, 'PUT', UPDATE_BODY);

      // Assert
      expect(response.status).toBe(200);
      expect(putTargets()[0]?.EcsParameters).toMatchObject(kept);
      expect(putTargets()[0]?.EcsParameters?.LaunchType).toBeUndefined();
      expect(response.body).toMatchObject({ scheduledTask: { launchType: null } });
    });

    it('should follow the latest revision when the task definition has none', async () => {
      // Arrange
      const familyArn = `${ARN_PREFIX}:task-definition/report`;
      mockRule([
        {
          ...CLUSTER_TARGET,
          EcsParameters: { ...CLUSTER_TARGET.EcsParameters, TaskDefinitionArn: familyArn },
        },
      ]);

      // Act
      await callRoute(routes, RULE_PATH, 'PUT', { ...UPDATE_BODY, taskDefinition: 'report' });

      // Assert
      expect(putTargets()[0]?.EcsParameters?.TaskDefinitionArn).toBe(familyArn);
    });

    it('should put the rule and its targets back when the new target is refused', async () => {
      // Arrange
      mockRule([CLUSTER_TARGET], { Description: 'Before' });
      eventsMock
        .on(PutTargetsCommand)
        .rejectsOnce(ecsError('ValidationException', 'Bad target.'))
        .resolves({ FailedEntryCount: 0 });

      // Act
      const response = await callRoute(routes, RULE_PATH, 'PUT', UPDATE_BODY);

      // Assert
      expect(response).toMatchObject({ status: 400, body: { error: { message: 'Bad target.' } } });
      expect(eventsMock.commandCalls(PutRuleCommand).at(-1)?.args[0].input).toMatchObject({
        Description: 'Before',
        ScheduleExpression: SCHEDULE,
      });
      expect(eventsMock.commandCalls(PutTargetsCommand).at(-1)?.args[0].input.Targets).toEqual([
        CLUSTER_TARGET,
      ]);
    });

    it('should clear the input when the last override is removed', async () => {
      // Arrange
      mockRule([
        { ...CLUSTER_TARGET, Input: '{"containerOverrides":[{"name":"app","command":["run"]}]}' },
      ]);

      // Act
      await callRoute(routes, RULE_PATH, 'PUT', { ...UPDATE_BODY, containerOverrides: [] });

      // Assert
      expect(putTargets()[0]).toMatchObject({ Id: 'Target1', Input: undefined });
    });
  });
});
