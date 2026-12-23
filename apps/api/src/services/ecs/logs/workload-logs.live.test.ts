import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  BUSYBOX_IMAGE,
  createEcsLiveFixture,
  sendOk,
  SLOW_TEST_TIMEOUT_MS,
  waitUntil,
} from '../ecs-live-fixture.js';
import type { TaskDetail, TaskSummary } from '../tasks/tasks-service.js';
import type { WorkloadLogsPage } from './workload-logs-service.js';

const fixture = createEcsLiveFixture('logs');
const logGroupName = `/ecs/${uniqueName('lc-ecs-logs')}`;
const logGroupPath = `/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`;

function busybox(name: string, script: string) {
  return {
    name,
    image: BUSYBOX_IMAGE,
    essential: name === 'web',
    command: ['sh', '-c', script],
    mountPoints: [{ sourceVolume: 'scratch', containerPath: '/scratch' }],
    logConfiguration: {
      logDriver: 'awslogs' as const,
      options: {
        'awslogs-group': logGroupName,
        'awslogs-region': 'us-east-1',
        'awslogs-stream-prefix': 'ecs',
      },
    },
  };
}

describeLive('ECS workload logs (live)', () => {
  let taskDefinition = '';

  beforeAll(async () => {
    await sendOk('/api/cloudwatch/log-groups', 'POST', { name: logGroupName });
    await fixture.createCluster();
    taskDefinition = await fixture.register({
      executionRoleArn: await fixture.createExecutionRole(),
      volumes: [{ name: 'scratch' }],
      containerDefinitions: [
        busybox('web', 'echo hello from web; sleep 60'),
        busybox('quiet', 'sleep 60'),
      ],
    });
  }, SLOW_TEST_TIMEOUT_MS);

  afterAll(async () => {
    await fixture.cleanUp();
    await sendOk(logGroupPath, 'DELETE');
  }, SLOW_TEST_TIMEOUT_MS);

  it(
    "should read a task's log events although one container wrote nothing",
    async () => {
      // Arrange
      const { tasks } = await sendOk<{ tasks: TaskSummary[] }>(
        `${fixture.clusterPath}/tasks`,
        'POST',
        { taskDefinition, count: 1, network: await fixture.network(), tags: {} },
      );
      const taskPath = `${fixture.clusterPath}/tasks/${tasks[0]?.taskId}`;

      // Act
      const page = await waitUntil(
        () => sendOk<WorkloadLogsPage>(`${taskPath}/logs`),
        ({ events }) => events.length > 0,
      );
      const { task } = await sendOk<{ task: TaskDetail }>(taskPath);

      // Assert
      expect(page.events).toMatchObject([
        { message: 'hello from web', containerName: 'web', taskId: tasks[0]?.taskId, logGroupName },
      ]);
      expect(task.volumes).toEqual([
        { name: 'scratch', type: 'bind', resourceId: null, status: null },
      ]);
      expect(task.containers.find(({ name }) => name === 'web')).toMatchObject({
        logConfiguration: { logGroupName, streamPrefix: 'ecs/web/' },
        mountPoints: [{ volumeName: 'scratch', containerPath: '/scratch', readOnly: false }],
      });
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it(
    "should read only the service's own tasks from a shared log group",
    async () => {
      // Arrange
      await sendOk(`${fixture.clusterPath}/services`, 'POST', {
        serviceName: 'lc-ecs-logs-svc',
        taskDefinition,
        desiredCount: 2,
        deployment: {
          minimumHealthyPercent: 100,
          maximumPercent: 200,
          circuitBreaker: { enable: false, rollback: false },
        },
        network: await fixture.network(),
        tags: {},
      });

      // Act
      const page = await waitUntil(
        () => sendOk<WorkloadLogsPage>(`${fixture.clusterPath}/services/lc-ecs-logs-svc/logs`),
        ({ events }) => events.length >= 2,
      );
      const { tasks } = await sendOk<{ tasks: TaskSummary[] }>(
        `${fixture.clusterPath}/tasks?serviceName=lc-ecs-logs-svc`,
      );

      // Assert: the first test's task wrote to the same group and is not among them
      expect(page.events.map((event) => event.taskId).sort()).toEqual(
        tasks.map((task) => task.taskId).sort(),
      );
    },
    SLOW_TEST_TIMEOUT_MS,
  );
});
