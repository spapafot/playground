import {
  DeleteTaskDefinitionsCommand,
  DeregisterTaskDefinitionCommand,
  ECSClient,
  RegisterTaskDefinitionCommand,
  type ContainerDefinition,
} from '@aws-sdk/client-ecs';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { RunTaskResult, StopTasksResult, TaskDetail, TaskSummary } from './tasks-service.js';

const NGINX_IMAGE = 'public.ecr.aws/docker/library/nginx:latest';
const BUSYBOX_IMAGE = 'public.ecr.aws/docker/library/busybox:latest';
const BUSYBOX_EXIT_CODE = 3;
const OVERRIDE_EXIT_CODE = 5;
// StopTask gives the container SIGTERM, which the emulator reports as 128 + 15
const SIGTERM_EXIT_CODE = 143;
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const POLL_INTERVAL_MS = 300;
// Tasks run after about 1.5 s and a command that exits stops them about 3 s later; the first
// pull of an image can take longer
const SETTLE_TIMEOUT_MS = 30_000;
const DELETE_TIMEOUT_MS = 15_000;
const SLOW_TEST_TIMEOUT_MS = 60_000;

const app = liveApp();
// Task definitions are registered straight in the emulator, so these tests do not depend on the
// task definitions area
const config = loadConfig();
const getEcs = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ecs-tasks-live-seed',
  (baseConfig) => new ECSClient(baseConfig),
);

const clusterName = uniqueName('lc-ecs-tk-cl');
const family = uniqueName('lc-ecs-tk-td');
const tasksPath = `/api/ecs/clusters/${clusterName}/tasks`;
const registeredRevisions: number[] = [];
let nginxRevision = 0;
let busyboxRevision = 0;
let network = { subnets: [] as string[], securityGroups: [] as string[], assignPublicIp: true };

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readJson<Body>(path: string): Promise<Body> {
  const response = await send(path);
  const body = (await response.json()) as Body;
  expect(response.status, `${path}: ${JSON.stringify(body)}`).toBe(200);
  return body;
}

async function waitFor<Value>(read: () => Promise<Value>, isDone: (value: Value) => boolean) {
  const deadline = Date.now() + SETTLE_TIMEOUT_MS;
  for (;;) {
    const value = await read();
    if (isDone(value) || Date.now() > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function registerRevision(container: ContainerDefinition): Promise<number> {
  const response = await getEcs().send(
    new RegisterTaskDefinitionCommand({
      family,
      requiresCompatibilities: ['FARGATE'],
      networkMode: 'awsvpc',
      cpu: '256',
      memory: '512',
      containerDefinitions: [{ essential: true, ...container }],
    }),
  );
  const revision = response.taskDefinition?.revision ?? 0;
  registeredRevisions.push(revision);
  return revision;
}

async function defaultNetwork(): Promise<typeof network> {
  const { vpcs } = await readJson<{ vpcs: { vpcId: string; isDefault: boolean }[] }>(
    '/api/ec2/network/vpcs',
  );
  const vpcId = vpcs.find((vpc) => vpc.isDefault)?.vpcId ?? '';
  const { subnets } = await readJson<{ subnets: { subnetId: string }[] }>(
    `/api/ec2/network/subnets?vpcId=${vpcId}`,
  );
  return {
    subnets: subnets.slice(0, 1).map((subnet) => subnet.subnetId),
    securityGroups: [],
    assignPublicIp: true,
  };
}

async function runTasks(body: Record<string, unknown>): Promise<RunTaskResult> {
  const response = await send(tasksPath, 'POST', {
    count: 1,
    launchType: 'FARGATE',
    network,
    ...body,
  });
  const result = (await response.json()) as RunTaskResult;
  expect(response.status, JSON.stringify(result)).toBe(201);
  return result;
}

function getTask(taskId: string): Promise<TaskDetail> {
  return readJson<{ task: TaskDetail }>(`${tasksPath}/${taskId}`).then((body) => body.task);
}

function waitForStatus(taskId: string, lastStatus: string): Promise<TaskDetail> {
  return waitFor(
    () => getTask(taskId),
    (task) => task.lastStatus === lastStatus,
  );
}

async function listTaskIds(desiredStatus: string): Promise<string[]> {
  const { tasks } = await readJson<{ tasks: TaskSummary[] }>(
    `${tasksPath}?desiredStatus=${desiredStatus}`,
  );
  return tasks.map((task) => task.taskId);
}

async function deleteClusterWithRetry(): Promise<void> {
  const deadline = Date.now() + DELETE_TIMEOUT_MS;
  for (;;) {
    const response = await send(`/api/ecs/clusters/${clusterName}`, 'DELETE');
    if (response.status !== HTTP_CONFLICT || Date.now() > deadline) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

describeLive('ECS tasks against the emulator', () => {
  beforeAll(async () => {
    const response = await send('/api/ecs/clusters', 'POST', {
      clusterName,
      containerInsights: 'disabled',
    });
    expect(response.status).toBe(201);
    nginxRevision = await registerRevision({ name: 'web', image: NGINX_IMAGE });
    busyboxRevision = await registerRevision({
      name: 'app',
      image: BUSYBOX_IMAGE,
      command: ['sh', '-c', `exit ${BUSYBOX_EXIT_CODE}`],
    });
    network = await defaultNetwork();
  });

  afterAll(async () => {
    const running = await listTaskIds('RUNNING');
    if (running.length > 0) await send(`${tasksPath}/stop`, 'POST', { taskIds: running });
    await deleteClusterWithRetry();
    const definitions = registeredRevisions.map((revision) => `${family}:${revision}`);
    for (const taskDefinition of definitions) {
      await getEcs().send(new DeregisterTaskDefinitionCommand({ taskDefinition }));
    }
    if (definitions.length > 0) {
      await getEcs().send(new DeleteTaskDefinitionsCommand({ taskDefinitions: definitions }));
    }
  });

  it(
    'should run tasks that reach RUNNING with their network, containers and tags',
    async () => {
      // Act
      const result = await runTasks({
        taskDefinition: `${family}:${nginxRevision}`,
        count: 2,
        group: 'lc-ecs-batch',
        tags: { team: 'ecs' },
      });
      const taskId = result.tasks[0]?.taskId ?? '';
      const running = await waitForStatus(taskId, 'RUNNING');

      // Assert
      expect(result.failures).toEqual([]);
      expect(result.tasks).toHaveLength(2);
      expect(result.tasks[0]).toMatchObject({
        clusterName,
        desiredStatus: 'RUNNING',
        taskDefinition: `${family}:${nginxRevision}`,
        group: 'lc-ecs-batch',
        launchType: 'FARGATE',
      });
      expect(running).toMatchObject({
        lastStatus: 'RUNNING',
        platformVersion: '1.4.0',
        cpuArchitecture: 'x86_64',
        cpu: '256',
        memory: '512',
        network: { subnetId: network.subnets[0], attachmentStatus: 'ATTACHED' },
        tags: { team: 'ecs' },
      });
      expect(running.network?.privateIpv4Address).toMatch(/^\d+\.\d+\.\d+\.\d+$/);
      expect(running.containers).toEqual([
        expect.objectContaining({
          name: 'web',
          image: NGINX_IMAGE,
          lastStatus: 'RUNNING',
          exitCode: null,
          essential: true,
        }),
      ]);
      expect(await listTaskIds('RUNNING')).toEqual(expect.arrayContaining([taskId]));
      expect(await listTaskIds('STOPPED')).not.toContain(taskId);
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it(
    'should stop a task whose essential container exits, with the exit code',
    async () => {
      // Arrange
      const result = await runTasks({ taskDefinition: `${family}:${busyboxRevision}` });
      const taskId = result.tasks[0]?.taskId ?? '';

      // Act
      const stopped = await waitForStatus(taskId, 'STOPPED');

      // Assert
      expect(stopped).toMatchObject({
        desiredStatus: 'STOPPED',
        stopCode: 'EssentialContainerExited',
        stoppedReason: 'Essential container in task exited',
      });
      expect(stopped.containers[0]?.exitCode).toBe(BUSYBOX_EXIT_CODE);
      expect(await listTaskIds('STOPPED')).toContain(taskId);
      expect(await listTaskIds('ANY')).toContain(taskId);
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it(
    'should apply a container command override',
    async () => {
      // Arrange
      const result = await runTasks({
        taskDefinition: `${family}:${nginxRevision}`,
        containerOverrides: [{ name: 'web', command: ['sh', '-c', `exit ${OVERRIDE_EXIT_CODE}`] }],
      });
      const taskId = result.tasks[0]?.taskId ?? '';

      // Act
      const stopped = await waitForStatus(taskId, 'STOPPED');

      // Assert
      expect(stopped.containers[0]?.exitCode).toBe(OVERRIDE_EXIT_CODE);
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it(
    'should stop running tasks and report the IDs it could not stop',
    async () => {
      // Arrange
      const result = await runTasks({ taskDefinition: `${family}:${nginxRevision}` });
      const taskId = result.tasks[0]?.taskId ?? '';
      const missingId = '0123456789abcdef0123456789abcdef';
      // A task stopped before it runs has no container exit code
      await waitForStatus(taskId, 'RUNNING');

      // Act
      const response = await send(`${tasksPath}/stop`, 'POST', {
        taskIds: [taskId, missingId],
        reason: 'Stopped by the live test',
      });
      const stopped = await waitForStatus(taskId, 'STOPPED');

      // Assert
      expect(response.status).toBe(200);
      const body = (await response.json()) as StopTasksResult;
      expect(body.stoppedTaskIds).toEqual([taskId]);
      expect(body.failures).toEqual([
        { taskId: missingId, message: 'The referenced task was not found' },
      ]);
      expect(stopped).toMatchObject({
        stopCode: 'UserInitiated',
        stoppedReason: 'Stopped by the live test',
      });
      expect(stopped.containers[0]?.exitCode).toBe(SIGTERM_EXIT_CODE);
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it('should run on a FARGATE_SPOT capacity provider strategy', async () => {
    // Act
    const result = await runTasks({
      taskDefinition: `${family}:${nginxRevision}`,
      launchType: undefined,
      capacityProviderStrategy: [{ capacityProvider: 'FARGATE_SPOT', weight: 1 }],
    });

    // Assert
    expect(result.tasks[0]).toMatchObject({
      launchType: 'FARGATE',
      capacityProviderName: 'FARGATE_SPOT',
    });
  });

  it(
    'should give a task the EBS volume its definition configures at deployment',
    async () => {
      // Arrange
      const { taskDefinition } = await getEcs().send(
        new RegisterTaskDefinitionCommand({
          family,
          requiresCompatibilities: ['FARGATE'],
          networkMode: 'awsvpc',
          cpu: '256',
          memory: '512',
          volumes: [{ name: 'data', configuredAtLaunch: true }],
          containerDefinitions: [
            {
              name: 'web',
              image: NGINX_IMAGE,
              mountPoints: [{ sourceVolume: 'data', containerPath: '/data' }],
            },
          ],
        }),
      );
      const revision = taskDefinition?.revision ?? 0;
      registeredRevisions.push(revision);

      // Act
      const result = await runTasks({
        taskDefinition: `${family}:${revision}`,
        volume: {
          name: 'data',
          sizeInGiB: 12,
          fileSystemType: 'xfs',
          deleteOnTermination: true,
        },
      });
      const taskId = result.tasks[0]?.taskId ?? '';
      const running = await waitForStatus(taskId, 'RUNNING');
      const volume = running.volumes[0];
      const volumePath = `/api/ec2/volumes/${volume?.resourceId}`;
      const created = await readJson<{ volume: { sizeGiB: number; volumeType: string } }>(
        volumePath,
      );
      await send(`${tasksPath}/stop`, 'POST', { taskIds: [taskId] });
      const statusAfterStop = await waitFor(
        async () => (await send(volumePath)).status,
        (status) => status === HTTP_NOT_FOUND,
      );

      // Assert
      expect(volume).toMatchObject({ name: 'data', type: 'ebs', status: 'ATTACHED' });
      expect(created.volume).toMatchObject({ sizeGiB: 12, volumeType: 'gp3' });
      expect(statusAfterStop).toBe(HTTP_NOT_FOUND);
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it('should replace the task tags', async () => {
    // Arrange
    const result = await runTasks({
      taskDefinition: `${family}:${nginxRevision}`,
      tags: { a: '1' },
    });
    const taskId = result.tasks[0]?.taskId ?? '';

    // Act
    const response = await send(`${tasksPath}/${taskId}/tags`, 'PUT', { tags: { team: 'ecs' } });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect((await getTask(taskId)).tags).toEqual({ team: 'ecs' });
  });

  it('should answer 404 for a missing task and task definition, 400 without a network', async () => {
    // Act
    const missingTask = await send(`${tasksPath}/0123456789abcdef0123456789abcdef`);
    const missingTaskDefinition = await send(tasksPath, 'POST', {
      taskDefinition: `${uniqueName('lc-ecs-tk-none')}:1`,
      count: 1,
      launchType: 'FARGATE',
      network,
    });
    const withoutNetwork = await send(tasksPath, 'POST', {
      taskDefinition: `${family}:${nginxRevision}`,
      count: 1,
      launchType: 'FARGATE',
    });

    // Assert
    expect(missingTask.status).toBe(HTTP_NOT_FOUND);
    expect(missingTaskDefinition.status).toBe(HTTP_NOT_FOUND);
    expect(withoutNetwork.status).toBe(400);
    expect(await withoutNetwork.json()).toMatchObject({
      error: { code: 'InvalidParameterException' },
    });
  });

  it('should refuse to delete the cluster with 409 while tasks are active', async () => {
    // Arrange
    await runTasks({ taskDefinition: `${family}:${nginxRevision}` });

    // Act
    const response = await send(`/api/ecs/clusters/${clusterName}`, 'DELETE');

    // Assert
    expect(response.status).toBe(HTTP_CONFLICT);
    expect(await response.json()).toMatchObject({
      error: { code: 'ClusterContainsTasksException' },
    });
  });
});
