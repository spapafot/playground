import {
  DescribeTaskDefinitionCommand,
  DescribeTasksCommand,
  ECSClient,
  ListTagsForResourceCommand,
  ListTasksCommand,
  RunTaskCommand,
  StopTaskCommand,
  TagResourceCommand,
  type Task,
} from '@aws-sdk/client-ecs';
import {
  AttachRolePolicyCommand,
  CreateRoleCommand,
  DeleteRoleCommand,
  GetRoleCommand,
  IAMClient,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestEcsContext, ecsError, withApiErrors } from '../ecs-test-context.js';
import { createTasksRoutes } from './routes.js';

const ecsMock = mockClient(ECSClient);
const iamMock = mockClient(IAMClient);
const CLUSTER = 'lc-ecs-cl';
const TASK_ID = '0123456789abcdef0123456789abcdef';
const TASKS_PATH = `/clusters/${CLUSTER}/tasks`;
const TASK_ARN = `arn:aws:ecs:us-east-1:000000000000:task/${CLUSTER}/${TASK_ID}`;

const RUNNING_TASK: Task = {
  taskArn: TASK_ARN,
  clusterArn: `arn:aws:ecs:us-east-1:000000000000:cluster/${CLUSTER}`,
  lastStatus: 'RUNNING',
  desiredStatus: 'RUNNING',
  taskDefinitionArn: 'arn:aws:ecs:us-east-1:000000000000:task-definition/web:1',
};

const RUN_BODY = {
  taskDefinition: 'web:1',
  count: 1,
  launchType: 'FARGATE',
  network: { subnets: ['subnet-1'], securityGroups: ['sg-1'], assignPublicIp: true },
};

const INFRASTRUCTURE_ROLE_ARN = 'arn:aws:iam::000000000000:role/ecsInfrastructureRole';
const VOLUME = {
  name: 'data',
  sizeInGiB: 10,
  fileSystemType: 'xfs',
  deleteOnTermination: true,
};

function routes() {
  return withApiErrors(createTasksRoutes(createTestEcsContext()));
}

describe('ECS tasks routes', () => {
  beforeEach(() => {
    ecsMock.reset();
    iamMock.reset();
  });

  describe('GET /clusters/:cluster/tasks', () => {
    it('should answer 200 with running tasks by default', async () => {
      // Arrange
      ecsMock.on(ListTasksCommand).resolves({ taskArns: [TASK_ARN] });
      ecsMock.on(DescribeTasksCommand).resolves({ tasks: [RUNNING_TASK] });

      // Act
      const response = await callRoute(routes(), TASKS_PATH);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        tasks: [{ taskId: TASK_ID, taskDefinition: 'web:1' }],
      });
      expect(ecsMock.commandCalls(ListTasksCommand)[0]?.args[0].input).toMatchObject({
        desiredStatus: 'RUNNING',
        serviceName: undefined,
      });
    });

    it('should pass the desired status and service name filters on', async () => {
      // Arrange
      ecsMock.on(ListTasksCommand).resolves({ taskArns: [] });

      // Act
      const response = await callRoute(
        routes(),
        `${TASKS_PATH}?desiredStatus=STOPPED&serviceName=lc-ecs-svc`,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(ecsMock.commandCalls(ListTasksCommand)[0]?.args[0].input).toMatchObject({
        desiredStatus: 'STOPPED',
        serviceName: 'lc-ecs-svc',
      });
    });

    it('should answer 400 for an unknown desired status', async () => {
      const response = await callRoute(routes(), `${TASKS_PATH}?desiredStatus=PENDING`);

      expect(response.status).toBe(400);
      expect(ecsMock.commandCalls(ListTasksCommand)).toHaveLength(0);
    });
  });

  describe('POST /clusters/:cluster/tasks', () => {
    it('should answer 201 with the started tasks and failures', async () => {
      // Arrange
      ecsMock.on(RunTaskCommand).resolves({ tasks: [RUNNING_TASK], failures: [] });

      // Act
      const response = await callRoute(routes(), TASKS_PATH, 'POST', {
        ...RUN_BODY,
        containerOverrides: [{ name: 'web', command: ['sh', '-c', 'exit 0'] }],
        tags: { team: 'ecs' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ tasks: [{ taskId: TASK_ID }], failures: [] });
    });

    it.each([
      ['more than 10 tasks', { ...RUN_BODY, count: 11 }],
      ['zero tasks', { ...RUN_BODY, count: 0 }],
      ['no task definition', { ...RUN_BODY, taskDefinition: '' }],
      [
        'an environment override without a name',
        {
          ...RUN_BODY,
          containerOverrides: [{ name: 'web', environment: [{ name: ' ', value: '' }] }],
        },
      ],
      ['an empty group', { ...RUN_BODY, group: '' }],
      ['a volume without a size', { ...RUN_BODY, volume: { ...VOLUME, sizeInGiB: 0 } }],
      ['another file system', { ...RUN_BODY, volume: { ...VOLUME, fileSystemType: 'ntfs' } }],
      [
        'a role that is not an ARN',
        { ...RUN_BODY, volume: { ...VOLUME, infrastructureRoleArn: 'my-role' } },
      ],
    ])('should answer 400 for %s', async (_label, body) => {
      // Act
      const response = await callRoute(routes(), TASKS_PATH, 'POST', body);

      // Assert
      expect(response.status).toBe(400);
      expect(ecsMock.commandCalls(RunTaskCommand)).toHaveLength(0);
    });

    it('should give each task a gp3 volume with the chosen role', async () => {
      // Arrange
      const roleArn = 'arn:aws:iam::000000000000:role/volumes';
      ecsMock.on(RunTaskCommand).resolves({ tasks: [RUNNING_TASK], failures: [] });

      // Act
      const response = await callRoute(routes(), TASKS_PATH, 'POST', {
        ...RUN_BODY,
        volume: { ...VOLUME, deleteOnTermination: false, infrastructureRoleArn: roleArn },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(ecsMock.commandCalls(RunTaskCommand)[0]?.args[0].input.volumeConfigurations).toEqual([
        {
          name: 'data',
          managedEBSVolume: {
            roleArn,
            volumeType: 'gp3',
            sizeInGiB: 10,
            filesystemType: 'xfs',
            terminationPolicy: { deleteOnTermination: false },
          },
        },
      ]);
      expect(iamMock.calls()).toHaveLength(0);
    });

    it('should make ecsInfrastructureRole for a volume, and take it back when no task runs', async () => {
      // Arrange
      iamMock
        .on(GetRoleCommand)
        .rejects(ecsError('NoSuchEntityException'))
        .on(CreateRoleCommand)
        .resolves({ Role: { Arn: INFRASTRUCTURE_ROLE_ARN } as never });
      ecsMock.on(RunTaskCommand).rejects(ecsError('ClientException', 'Refused.'));

      // Act
      const response = await callRoute(routes(), TASKS_PATH, 'POST', {
        ...RUN_BODY,
        volume: VOLUME,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(iamMock.commandCalls(AttachRolePolicyCommand)[0]?.args[0].input).toEqual({
        RoleName: 'ecsInfrastructureRole',
        PolicyArn:
          'arn:aws:iam::aws:policy/service-role/AmazonECSInfrastructureRolePolicyForVolumes',
      });
      expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(1);
    });

    it('should answer 404 when the task definition does not exist', async () => {
      ecsMock.on(RunTaskCommand).rejects(ecsError('ClientException', 'TaskDefinition not found.'));

      const response = await callRoute(routes(), TASKS_PATH, 'POST', RUN_BODY);

      expect(response.status).toBe(404);
    });

    it('should answer 400 with the emulator message for a missing network configuration', async () => {
      // Arrange
      const message =
        "Network Configuration must be provided when networkMode 'awsvpc' is specified.";
      ecsMock.on(RunTaskCommand).rejects(ecsError('InvalidParameterException', message));

      // Act
      const response = await callRoute(routes(), TASKS_PATH, 'POST', {
        taskDefinition: 'web:1',
        count: 1,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: { code: 'InvalidParameterException', message } });
    });
  });

  describe('POST /clusters/:cluster/tasks/stop', () => {
    it('should answer 200 with the stopped tasks and per-task failures', async () => {
      // Arrange
      ecsMock
        .on(StopTaskCommand, { task: TASK_ID })
        .resolves({})
        .on(StopTaskCommand, { task: 'missing' })
        .rejects(ecsError('InvalidParameterException', 'The referenced task was not found'));

      // Act
      const response = await callRoute(routes(), `${TASKS_PATH}/stop`, 'POST', {
        taskIds: [TASK_ID, 'missing'],
        reason: 'Stopped from Playground',
      });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        stoppedTaskIds: [TASK_ID],
        failures: [{ taskId: 'missing', message: 'The referenced task was not found' }],
      });
    });

    it('should answer 400 for an empty task list', async () => {
      const response = await callRoute(routes(), `${TASKS_PATH}/stop`, 'POST', { taskIds: [] });

      expect(response.status).toBe(400);
      expect(ecsMock.commandCalls(StopTaskCommand)).toHaveLength(0);
    });
  });

  describe('GET /clusters/:cluster/tasks/:task', () => {
    it('should answer 200 with the task under "task"', async () => {
      // Arrange
      ecsMock.on(DescribeTasksCommand).resolves({ tasks: [RUNNING_TASK] });
      ecsMock.on(DescribeTaskDefinitionCommand).resolves({ taskDefinition: {} });

      // Act
      const response = await callRoute(routes(), `${TASKS_PATH}/${TASK_ID}`);

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ task: { taskId: TASK_ID, containers: [], tags: {} } });
    });

    it('should answer 404 for a MISSING task', async () => {
      // Arrange
      ecsMock
        .on(DescribeTasksCommand)
        .resolves({ tasks: [], failures: [{ arn: TASK_ARN, reason: 'MISSING' }] });

      // Act
      const response = await callRoute(routes(), `${TASKS_PATH}/${TASK_ID}`);

      // Assert
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ error: { code: 'TaskNotFoundException' } });
    });
  });

  describe('PUT /clusters/:cluster/tasks/:task/tags', () => {
    it('should answer 204 after replacing the tags', async () => {
      // Arrange
      ecsMock.on(DescribeTasksCommand).resolves({ tasks: [RUNNING_TASK] });
      ecsMock.on(DescribeTaskDefinitionCommand).resolves({});
      ecsMock.on(ListTagsForResourceCommand).resolves({});
      ecsMock.on(TagResourceCommand).resolves({});

      // Act
      const response = await callRoute(routes(), `${TASKS_PATH}/${TASK_ID}/tags`, 'PUT', {
        tags: { team: 'ecs' },
      });

      // Assert
      expect(response.status).toBe(204);
      expect(ecsMock.commandCalls(TagResourceCommand)[0]?.args[0].input.resourceArn).toBe(TASK_ARN);
    });

    it('should answer 404 for a missing task', async () => {
      ecsMock.on(DescribeTasksCommand).resolves({ tasks: [] });

      const response = await callRoute(routes(), `${TASKS_PATH}/${TASK_ID}/tags`, 'PUT', {
        tags: {},
      });

      expect(response.status).toBe(404);
    });
  });
});
