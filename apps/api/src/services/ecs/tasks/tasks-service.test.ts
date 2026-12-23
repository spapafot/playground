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
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { toTaskSetup } from '../container-setup.js';
import { createTestEcsContext, ecsError } from '../ecs-test-context.js';
import {
  getTask,
  listTasks,
  runTask,
  setTaskTags,
  stopTasks,
  toTaskDetail,
  toTaskSummary,
} from './tasks-service.js';

const ecsMock = mockClient(ECSClient);
const CLUSTER = 'lc-ecs-cl';
const ARN_PREFIX = 'arn:aws:ecs:us-east-1:000000000000';
const TASK_ID = '0123456789abcdef0123456789abcdef';
const TASK_ARN = `${ARN_PREFIX}:task/${CLUSTER}/${TASK_ID}`;
const TASK_DEFINITION_ARN = `${ARN_PREFIX}:task-definition/web:4`;

function task(overrides: Partial<Task> = {}): Task {
  return {
    taskArn: TASK_ARN,
    clusterArn: `${ARN_PREFIX}:cluster/${CLUSTER}`,
    lastStatus: 'RUNNING',
    desiredStatus: 'RUNNING',
    taskDefinitionArn: TASK_DEFINITION_ARN,
    healthStatus: 'UNKNOWN',
    createdAt: new Date('2026-12-08T10:00:00.000Z'),
    startedAt: new Date('2026-12-08T10:00:01.500Z'),
    group: 'family:web',
    launchType: 'FARGATE',
    capacityProviderName: 'FARGATE',
    cpu: '256',
    memory: '512',
    ...overrides,
  };
}

describe('tasks-service', () => {
  beforeEach(() => {
    ecsMock.reset();
  });

  describe('toTaskSummary', () => {
    it('should take the task ID and cluster name from the ARNs', () => {
      // Act
      const summary = toTaskSummary(task({ startedBy: 'ecs-svc/1' }));

      // Assert
      expect(summary).toEqual({
        taskArn: TASK_ARN,
        taskId: TASK_ID,
        clusterName: CLUSTER,
        lastStatus: 'RUNNING',
        desiredStatus: 'RUNNING',
        taskDefinition: 'web:4',
        healthStatus: 'UNKNOWN',
        createdAt: '2026-12-08T10:00:00.000Z',
        startedAt: '2026-12-08T10:00:01.500Z',
        stoppedAt: null,
        startedBy: 'ecs-svc/1',
        group: 'family:web',
        launchType: 'FARGATE',
        capacityProviderName: 'FARGATE',
        cpu: '256',
        memory: '512',
      });
    });
  });

  describe('toTaskDetail', () => {
    it('should read the network from the ENI attachment and the architecture attribute', () => {
      // Arrange
      const source = task({
        platformVersion: '1.4.0',
        platformFamily: 'Linux',
        availabilityZone: 'us-east-1a',
        attributes: [{ name: 'ecs.cpu-architecture', value: 'x86_64' }],
        attachments: [
          {
            type: 'ElasticNetworkInterface',
            status: 'ATTACHED',
            details: [
              { name: 'subnetId', value: 'subnet-1' },
              { name: 'networkInterfaceId', value: 'eni-1' },
              { name: 'macAddress', value: '02:00:00:00:00:01' },
              { name: 'privateIPv4Address', value: '172.31.0.4' },
            ],
          },
        ],
        containers: [
          { name: 'web', image: 'nginx', lastStatus: 'RUNNING', healthStatus: 'UNKNOWN' },
          { name: 'sidecar', image: 'busybox', lastStatus: 'STOPPED', exitCode: 3, reason: 'x' },
        ],
        tags: [{ key: 'team', value: 'ecs' }],
      });
      const setup = toTaskSetup({
        containerDefinitions: [
          {
            name: 'web',
            image: 'nginx',
            portMappings: [{ name: 'http', containerPort: 80, protocol: 'tcp' }],
            mountPoints: [{ sourceVolume: 'data', containerPath: '/data' }],
            logConfiguration: {
              logDriver: 'awslogs',
              options: { 'awslogs-group': '/ecs/web', 'awslogs-stream-prefix': 'ecs' },
            },
          },
          { name: 'sidecar', image: 'busybox', essential: false },
        ],
      });

      // Act
      const detail = toTaskDetail(source, setup);

      // Assert
      expect(detail).toMatchObject({
        platformVersion: '1.4.0',
        platformFamily: 'Linux',
        cpuArchitecture: 'x86_64',
        availabilityZone: 'us-east-1a',
        network: {
          subnetId: 'subnet-1',
          networkInterfaceId: 'eni-1',
          privateIpv4Address: '172.31.0.4',
          macAddress: '02:00:00:00:00:01',
          attachmentStatus: 'ATTACHED',
        },
        tags: { team: 'ecs' },
      });
      expect(detail.containers).toEqual([
        {
          name: 'web',
          image: 'nginx',
          imageDigest: null,
          lastStatus: 'RUNNING',
          healthStatus: 'UNKNOWN',
          exitCode: null,
          reason: null,
          essential: true,
          logConfiguration: { logGroupName: '/ecs/web', streamPrefix: 'ecs/web/' },
          portMappings: [{ name: 'http', containerPort: 80, protocol: 'tcp', appProtocol: null }],
          mountPoints: [{ volumeName: 'data', containerPath: '/data', readOnly: false }],
        },
        {
          name: 'sidecar',
          image: 'busybox',
          imageDigest: null,
          lastStatus: 'STOPPED',
          healthStatus: null,
          exitCode: 3,
          reason: 'x',
          essential: false,
          logConfiguration: null,
          portMappings: [],
          mountPoints: [],
        },
      ]);
    });

    it('should answer a null network without an ENI attachment', () => {
      const detail = toTaskDetail(task(), null);

      expect(detail.network).toBeNull();
      expect(detail.cpuArchitecture).toBeNull();
      expect(detail.volumes).toEqual([]);
    });

    it('should show what is behind each volume of the task definition', () => {
      // Arrange
      const source = task({
        attachments: [
          {
            type: 'AmazonElasticBlockStorage',
            status: 'ATTACHED',
            details: [
              { name: 'volumeName', value: 'data' },
              { name: 'volumeId', value: 'vol-1' },
            ],
          },
        ],
      });
      const setup = toTaskSetup({
        volumes: [
          { name: 'scratch', host: {} },
          { name: 'data', configuredAtLaunch: true },
          { name: 'shared', efsVolumeConfiguration: { fileSystemId: 'fs-1' } },
        ],
      });

      // Act
      const { volumes } = toTaskDetail(source, setup);

      // Assert
      expect(volumes).toEqual([
        { name: 'scratch', type: 'bind', resourceId: null, status: null },
        { name: 'data', type: 'ebs', resourceId: 'vol-1', status: 'ATTACHED' },
        { name: 'shared', type: 'efs', resourceId: 'fs-1', status: null },
      ]);
    });
  });

  describe('listTasks', () => {
    it('should list running tasks of one service and describe them', async () => {
      // Arrange
      ecsMock.on(ListTasksCommand).resolves({ taskArns: [TASK_ARN] });
      ecsMock.on(DescribeTasksCommand).resolves({ tasks: [task()] });

      // Act
      const tasks = await listTasks(createTestEcsContext(), CLUSTER, 'RUNNING', 'lc-ecs-svc');

      // Assert
      expect(tasks.map((item) => item.taskId)).toEqual([TASK_ID]);
      expect(ecsMock.commandCalls(ListTasksCommand)[0]?.args[0].input).toEqual({
        cluster: CLUSTER,
        desiredStatus: 'RUNNING',
        serviceName: 'lc-ecs-svc',
        nextToken: undefined,
      });
    });

    it('should list both desired statuses for ANY and describe each task once', async () => {
      // Arrange
      const stoppedArn = `${ARN_PREFIX}:task/${CLUSTER}/stopped`;
      ecsMock
        .on(ListTasksCommand, { desiredStatus: 'RUNNING' })
        .resolves({ taskArns: [TASK_ARN] })
        .on(ListTasksCommand, { desiredStatus: 'STOPPED' })
        .resolves({ taskArns: [stoppedArn, TASK_ARN] });
      ecsMock.on(DescribeTasksCommand).resolves({ tasks: [] });

      // Act
      await listTasks(createTestEcsContext(), CLUSTER, 'ANY');

      // Assert
      const statuses = ecsMock
        .commandCalls(ListTasksCommand)
        .map((call) => call.args[0].input.desiredStatus);
      expect(statuses.sort()).toEqual(['RUNNING', 'STOPPED']);
      expect(ecsMock.commandCalls(DescribeTasksCommand)[0]?.args[0].input.tasks).toEqual([
        TASK_ARN,
        stoppedArn,
      ]);
    });

    it('should follow the next token over every page', async () => {
      // Arrange
      ecsMock
        .on(ListTasksCommand, { nextToken: undefined })
        .resolves({ taskArns: ['a'], nextToken: 'page-2' })
        .on(ListTasksCommand, { nextToken: 'page-2' })
        .resolves({ taskArns: ['b'] });
      ecsMock.on(DescribeTasksCommand).resolves({ tasks: [] });

      // Act
      await listTasks(createTestEcsContext(), CLUSTER, 'STOPPED');

      // Assert
      expect(ecsMock.commandCalls(DescribeTasksCommand)[0]?.args[0].input.tasks).toEqual([
        'a',
        'b',
      ]);
    });

    it('should not describe anything when there are no tasks', async () => {
      ecsMock.on(ListTasksCommand).resolves({ taskArns: [] });

      const tasks = await listTasks(createTestEcsContext(), CLUSTER, 'RUNNING');

      expect(tasks).toEqual([]);
      expect(ecsMock.commandCalls(DescribeTasksCommand)).toHaveLength(0);
    });
  });

  describe('getTask', () => {
    it('should describe the task with tags and take essential flags from its task definition', async () => {
      // Arrange
      ecsMock
        .on(DescribeTasksCommand)
        .resolves({ tasks: [task({ containers: [{ name: 'web' }] })] });
      ecsMock.on(DescribeTaskDefinitionCommand).resolves({
        taskDefinition: { containerDefinitions: [{ name: 'web', essential: false }] },
      });

      // Act
      const detail = await getTask(createTestEcsContext(), CLUSTER, TASK_ID);

      // Assert
      expect(detail.containers[0]?.essential).toBe(false);
      expect(ecsMock.commandCalls(DescribeTasksCommand)[0]?.args[0].input).toEqual({
        cluster: CLUSTER,
        tasks: [TASK_ID],
        include: ['TAGS'],
      });
      expect(ecsMock.commandCalls(DescribeTaskDefinitionCommand)[0]?.args[0].input).toEqual({
        taskDefinition: TASK_DEFINITION_ARN,
      });
    });

    it('should treat a container without an essential flag as essential', async () => {
      ecsMock
        .on(DescribeTasksCommand)
        .resolves({ tasks: [task({ containers: [{ name: 'web' }] })] });
      ecsMock
        .on(DescribeTaskDefinitionCommand)
        .resolves({ taskDefinition: { containerDefinitions: [{ name: 'web' }] } });

      const detail = await getTask(createTestEcsContext(), CLUSTER, TASK_ID);

      expect(detail.containers[0]?.essential).toBe(true);
    });

    it('should answer null essential flags when the task definition cannot be described', async () => {
      // Arrange
      ecsMock
        .on(DescribeTasksCommand)
        .resolves({ tasks: [task({ containers: [{ name: 'web' }] })] });
      ecsMock
        .on(DescribeTaskDefinitionCommand)
        .rejects(ecsError('ClientException', 'Unable to describe task definition.'));

      // Act
      const detail = await getTask(createTestEcsContext(), CLUSTER, TASK_ID);

      // Assert
      expect(detail.containers[0]?.essential).toBeNull();
    });

    it('should throw a 404 error for a MISSING task', async () => {
      // Arrange
      ecsMock
        .on(DescribeTasksCommand)
        .resolves({ tasks: [], failures: [{ arn: TASK_ARN, reason: 'MISSING' }] });

      // Act
      const result = getTask(createTestEcsContext(), CLUSTER, TASK_ID);

      // Assert
      await expect(result).rejects.toMatchObject({
        name: 'TaskNotFoundException',
        message: `The task ${TASK_ID} does not exist in the cluster ${CLUSTER}.`,
        $metadata: { httpStatusCode: 404 },
      });
    });
  });

  describe('runTask', () => {
    it('should send compute, network, non-empty overrides, group and tags', async () => {
      // Arrange
      ecsMock.on(RunTaskCommand).resolves({ tasks: [task({ lastStatus: 'PROVISIONING' })] });

      // Act
      const result = await runTask(createTestEcsContext(), CLUSTER, {
        taskDefinition: 'web:4',
        count: 2,
        launchType: 'FARGATE',
        group: 'batch',
        network: { subnets: ['subnet-1'], securityGroups: [], assignPublicIp: false },
        containerOverrides: [
          {
            name: 'web',
            command: ['sh', '-c', 'exit 5'],
            environment: [{ name: 'A', value: '1' }],
          },
          { name: 'sidecar', command: [], environment: [] },
        ],
        tags: { team: 'ecs' },
      });

      // Assert
      expect(result).toEqual({
        tasks: [expect.objectContaining({ taskId: TASK_ID, lastStatus: 'PROVISIONING' })],
        failures: [],
      });
      expect(ecsMock.commandCalls(RunTaskCommand)[0]?.args[0].input).toEqual({
        cluster: CLUSTER,
        taskDefinition: 'web:4',
        count: 2,
        launchType: 'FARGATE',
        platformVersion: undefined,
        group: 'batch',
        networkConfiguration: {
          awsvpcConfiguration: {
            subnets: ['subnet-1'],
            securityGroups: undefined,
            assignPublicIp: 'DISABLED',
          },
        },
        overrides: {
          containerOverrides: [
            {
              name: 'web',
              command: ['sh', '-c', 'exit 5'],
              environment: [{ name: 'A', value: '1' }],
            },
          ],
        },
        tags: [{ key: 'team', value: 'ecs' }],
      });
    });

    it('should leave overrides out when every override is empty', async () => {
      ecsMock.on(RunTaskCommand).resolves({});

      await runTask(createTestEcsContext(), CLUSTER, {
        taskDefinition: 'web',
        count: 1,
        containerOverrides: [{ name: 'web' }],
        tags: {},
      });

      const sent = ecsMock.commandCalls(RunTaskCommand)[0]?.args[0].input;
      expect(sent?.overrides).toBeUndefined();
      expect(sent?.tags).toBeUndefined();
    });

    it('should answer the failures RunTask reports in its body as data', async () => {
      // Arrange
      ecsMock.on(RunTaskCommand).resolves({
        tasks: [],
        failures: [{ arn: 'arn:x', reason: 'RESOURCE:MEMORY', detail: 'No capacity' }, {}],
      });

      // Act
      const result = await runTask(createTestEcsContext(), CLUSTER, {
        taskDefinition: 'web:4',
        count: 1,
        tags: {},
      });

      // Assert
      expect(result).toEqual({
        tasks: [],
        failures: [
          { arn: 'arn:x', reason: 'RESOURCE:MEMORY', detail: 'No capacity' },
          { arn: null, reason: '', detail: null },
        ],
      });
    });
  });

  describe('stopTasks', () => {
    it('should stop every task with the reason and report the ones that failed', async () => {
      // Arrange
      ecsMock
        .on(StopTaskCommand, { task: 'good' })
        .resolves({})
        .on(StopTaskCommand, { task: 'gone' })
        .rejects(ecsError('InvalidParameterException', 'The referenced task was not found'));

      // Act
      const result = await stopTasks(createTestEcsContext(), CLUSTER, ['good', 'gone'], 'Done');

      // Assert
      expect(result).toEqual({
        stoppedTaskIds: ['good'],
        failures: [{ taskId: 'gone', message: 'The referenced task was not found' }],
      });
      expect(ecsMock.commandCalls(StopTaskCommand)[0]?.args[0].input).toEqual({
        cluster: CLUSTER,
        task: 'good',
        reason: 'Done',
      });
    });
  });

  describe('setTaskTags', () => {
    it('should replace the tags on the task ARN', async () => {
      // Arrange
      ecsMock.on(DescribeTasksCommand).resolves({ tasks: [task()] });
      ecsMock.on(DescribeTaskDefinitionCommand).resolves({});
      ecsMock.on(ListTagsForResourceCommand).resolves({});
      ecsMock.on(TagResourceCommand).resolves({});

      // Act
      await setTaskTags(createTestEcsContext(), CLUSTER, TASK_ID, { team: 'ecs' });

      // Assert
      expect(ecsMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
        resourceArn: TASK_ARN,
        tags: [{ key: 'team', value: 'ecs' }],
      });
    });
  });
});
