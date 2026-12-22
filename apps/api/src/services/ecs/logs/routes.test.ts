import {
  CloudWatchLogsClient,
  DescribeLogStreamsCommand,
  FilterLogEventsCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  DescribeServicesCommand,
  DescribeTaskDefinitionCommand,
  DescribeTasksCommand,
  ECSClient,
  ListTasksCommand,
  type ContainerDefinition,
} from '@aws-sdk/client-ecs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestEcsContext, ecsError, withApiErrors } from '../ecs-test-context.js';
import { createWorkloadLogsRoutes } from './routes.js';

const ecsMock = mockClient(ECSClient);
const logsMock = mockClient(CloudWatchLogsClient);
const routes = withApiErrors(createWorkloadLogsRoutes(createTestEcsContext()));

const ARN_PREFIX = 'arn:aws:ecs:us-east-1:000000000000';
const CLUSTER = 'dev';
const TASK_LOGS_PATH = `/clusters/${CLUSTER}/tasks/task-1/logs`;
const SERVICE_LOGS_PATH = `/clusters/${CLUSTER}/services/api/logs`;
const FIRST_EVENT_TIME = Date.parse('2026-12-08T10:00:00.000Z');

function container(name: string, logGroupName: string): ContainerDefinition {
  return {
    name,
    logConfiguration: {
      logDriver: 'awslogs',
      options: { 'awslogs-group': logGroupName, 'awslogs-stream-prefix': 'ecs' },
    },
  };
}

function task(taskId: string, createdAt = '2026-12-08T10:00:00.000Z') {
  return {
    taskArn: `${ARN_PREFIX}:task/${CLUSTER}/${taskId}`,
    clusterArn: `${ARN_PREFIX}:cluster/${CLUSTER}`,
    taskDefinitionArn: `${ARN_PREFIX}:task-definition/web:1`,
    createdAt: new Date(createdAt),
  };
}

function event(id: string, logStreamName: string, offsetMs: number) {
  return {
    eventId: id,
    logStreamName,
    message: `message ${id}`,
    timestamp: FIRST_EVENT_TIME + offsetMs,
  };
}

describe('workload logs routes', () => {
  beforeEach(() => {
    ecsMock.reset();
    logsMock.reset();
    ecsMock.on(DescribeTasksCommand).resolves({ tasks: [task('task-1')] });
    ecsMock.on(DescribeTaskDefinitionCommand).resolves({
      taskDefinition: {
        containerDefinitions: [container('web', '/ecs/web'), container('proxy', '/ecs/proxy')],
      },
    });
    logsMock
      .on(DescribeLogStreamsCommand, { logStreamNamePrefix: 'ecs/web/task-1' })
      .resolves({ logStreams: [{ logStreamName: 'ecs/web/task-1' }] });
    logsMock
      .on(DescribeLogStreamsCommand, { logStreamNamePrefix: 'ecs/proxy/task-1' })
      .resolves({ logStreams: [{ logStreamName: 'ecs/proxy/task-1' }] });
  });

  it("should merge the events of a task's containers, oldest first", async () => {
    // Arrange
    logsMock
      .on(FilterLogEventsCommand, { logGroupName: '/ecs/web' })
      .resolves({ events: [event('b', 'ecs/web/task-1', 2000)], nextToken: 'web-token' });
    logsMock
      .on(FilterLogEventsCommand, { logGroupName: '/ecs/proxy' })
      .resolves({ events: [event('a', 'ecs/proxy/task-1', 1000)] });

    // Act
    const { status, body } = await callRoute(routes, `${TASK_LOGS_PATH}?filterPattern=error`);

    // Assert
    expect(status).toBe(200);
    expect(body?.events).toEqual([
      {
        id: 'a',
        timestamp: '2026-12-08T10:00:01.000Z',
        message: 'message a',
        containerName: 'proxy',
        taskId: 'task-1',
        logGroupName: '/ecs/proxy',
        logStreamName: 'ecs/proxy/task-1',
      },
      expect.objectContaining({ id: 'b', containerName: 'web', taskId: 'task-1' }),
    ]);
    expect(logsMock.commandCalls(FilterLogEventsCommand)[0]?.args[0].input.filterPattern).toBe(
      'error',
    );
  });

  it('should continue only the log groups that have more events', async () => {
    // Arrange
    logsMock
      .on(FilterLogEventsCommand, { logGroupName: '/ecs/web' })
      .resolves({ events: [event('b', 'ecs/web/task-1', 2000)], nextToken: 'web-token' });
    logsMock.on(FilterLogEventsCommand, { logGroupName: '/ecs/proxy' }).resolves({ events: [] });
    const first = await callRoute(routes, TASK_LOGS_PATH);
    logsMock.resetHistory();

    // Act
    await callRoute(routes, `${TASK_LOGS_PATH}?nextToken=${String(first.body?.nextToken)}`);

    // Assert
    const calls = logsMock.commandCalls(FilterLogEventsCommand);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args[0].input).toMatchObject({
      logGroupName: '/ecs/web',
      nextToken: 'web-token',
    });
  });

  it('should read one container only when asked', async () => {
    // Arrange
    logsMock.on(FilterLogEventsCommand).resolves({ events: [] });

    // Act
    await callRoute(routes, `${TASK_LOGS_PATH}?containerName=web`);

    // Assert
    const calls = logsMock.commandCalls(FilterLogEventsCommand);
    expect(calls.map((call) => call.args[0].input.logStreamNames)).toEqual([['ecs/web/task-1']]);
  });

  it('should answer no events while the log group does not exist', async () => {
    // Arrange
    logsMock.on(DescribeLogStreamsCommand).rejects(ecsError('ResourceNotFoundException'));

    // Act
    const { status, body } = await callRoute(routes, TASK_LOGS_PATH);

    // Assert
    expect(status).toBe(200);
    expect(body).toEqual({ events: [], nextToken: null });
    expect(logsMock.commandCalls(FilterLogEventsCommand)).toHaveLength(0);
  });

  it("should read only the streams of the service's own tasks, newest first", async () => {
    // Arrange
    ecsMock.on(DescribeServicesCommand).resolves({
      services: [
        {
          serviceName: 'api',
          status: 'ACTIVE',
          taskDefinition: `${ARN_PREFIX}:task-definition/web:1`,
        },
      ],
    });
    const tasks = [task('task-1'), task('task-2', '2026-12-08T11:00:00.000Z'), task('silent')];
    ecsMock.on(ListTasksCommand).resolves({ taskArns: tasks.map(({ taskArn }) => taskArn) });
    ecsMock.on(DescribeTasksCommand).resolves({ tasks });
    logsMock.on(DescribeLogStreamsCommand, { logStreamNamePrefix: 'ecs/web/' }).resolves({
      logStreams: [
        { logStreamName: 'ecs/web/another-service' },
        { logStreamName: 'ecs/web/task-1' },
        { logStreamName: 'ecs/web/task-2' },
      ],
    });
    logsMock.on(FilterLogEventsCommand).resolves({ events: [] });

    // Act
    const { status } = await callRoute(routes, `${SERVICE_LOGS_PATH}?containerName=web`);

    // Assert
    expect(status).toBe(200);
    const [call] = logsMock.commandCalls(FilterLogEventsCommand);
    expect(call?.args[0].input.logStreamNames).toEqual(['ecs/web/task-2', 'ecs/web/task-1']);
  });

  it('should refuse a page token it did not make', async () => {
    const { status } = await callRoute(routes, `${TASK_LOGS_PATH}?nextToken=nonsense`);

    expect(status).toBe(400);
  });

  it('should answer 404 for a task that does not exist', async () => {
    ecsMock.on(DescribeTasksCommand).resolves({ tasks: [], failures: [{ reason: 'MISSING' }] });

    const { status } = await callRoute(routes, TASK_LOGS_PATH);

    expect(status).toBe(404);
  });
});
