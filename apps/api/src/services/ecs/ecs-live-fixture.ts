import {
  DeleteTaskDefinitionsCommand,
  DeregisterTaskDefinitionCommand,
  ECSClient,
  RegisterTaskDefinitionCommand,
  type RegisterTaskDefinitionCommandInput,
} from '@aws-sdk/client-ecs';
import { expect } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { liveApp, uniqueName } from '../../test/live-emulator.js';
import type { NetworkInput } from './ecs-common.js';

/** Steps the ECS live tests share: a cluster, task definitions and a service or task to look at. */

export const NGINX_IMAGE = 'public.ecr.aws/docker/library/nginx:latest';
export const BUSYBOX_IMAGE = 'public.ecr.aws/docker/library/busybox:latest';
export const SLOW_TEST_TIMEOUT_MS = 90_000;

const EXECUTION_POLICY_ARN =
  'arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy';
const POLL_INTERVAL_MS = 500;
// A task runs after about 1.5 s; the first pull of an image can take longer
const SETTLE_TIMEOUT_MS = 40_000;
const HTTP_CONFLICT = 409;
const HTTP_CREATED = 201;

const app = liveApp();
const config = loadConfig();
// Task definitions are registered straight in the emulator, so a test of one area does not
// depend on the task definitions area
const getEcs = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ecs-live-fixture',
  (baseConfig) => new ECSClient(baseConfig),
);

export async function send(path: string, method = 'GET', body?: unknown): Promise<Response> {
  return app.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Sends a request that must succeed and answers its JSON body. */
export async function sendOk<Body>(path: string, method = 'GET', body?: unknown): Promise<Body> {
  const response = await send(path, method, body);
  const text = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${text}`).toBe(true);
  return (text ? JSON.parse(text) : null) as Body;
}

export async function waitUntil<Value>(
  read: () => Promise<Value>,
  isDone: (value: Value) => boolean,
  timeoutMs = SETTLE_TIMEOUT_MS,
): Promise<Value> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (isDone(value) || Date.now() > deadline) return value;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

export interface EcsLiveFixture {
  clusterName: string;
  clusterPath: string;
  /** A role for the awslogs driver and image pulls; one per fixture, deleted with it. */
  createExecutionRole: () => Promise<string>;
  network: () => Promise<NetworkInput & { vpcId: string }>;
  /** Registers a Fargate revision in this fixture's family and answers "family:revision". */
  register: (input: Partial<RegisterTaskDefinitionCommandInput>) => Promise<string>;
  createCluster: (settings?: Record<string, unknown>) => Promise<void>;
  /** Force deletes every service, stops every task, deletes the cluster and the revisions. */
  cleanUp: () => Promise<void>;
}

/** Names are unique per area, so live test files can run side by side. */
export function createEcsLiveFixture(area: string): EcsLiveFixture {
  const clusterName = uniqueName(`lc-ecs-${area}`);
  const family = uniqueName(`lc-ecs-${area}`);
  const clusterPath = `/api/ecs/clusters/${clusterName}`;
  const revisions: string[] = [];
  let hasExecutionRole = false;

  async function createExecutionRole(): Promise<string> {
    const { role } = await sendOk<{ role: { arn: string } }>('/api/iam/roles', 'POST', {
      roleName: family,
      trustPolicy: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { Service: 'ecs-tasks.amazonaws.com' },
            Action: 'sts:AssumeRole',
          },
        ],
      }),
      policyArns: [EXECUTION_POLICY_ARN],
    });
    hasExecutionRole = true;
    return role.arn;
  }

  async function network() {
    const { vpcs } = await sendOk<{ vpcs: { vpcId: string; isDefault: boolean }[] }>(
      '/api/ec2/network/vpcs',
    );
    const vpcId = vpcs.find((vpc) => vpc.isDefault)?.vpcId ?? '';
    const { subnets } = await sendOk<{ subnets: { subnetId: string }[] }>(
      `/api/ec2/network/subnets?vpcId=${vpcId}`,
    );
    return {
      vpcId,
      subnets: subnets.map(({ subnetId }) => subnetId),
      securityGroups: [],
      assignPublicIp: true,
    };
  }

  async function register(input: Partial<RegisterTaskDefinitionCommandInput>): Promise<string> {
    const response = await getEcs().send(
      new RegisterTaskDefinitionCommand({
        family,
        requiresCompatibilities: ['FARGATE'],
        networkMode: 'awsvpc',
        cpu: '256',
        memory: '512',
        containerDefinitions: [{ name: 'web', image: NGINX_IMAGE, essential: true }],
        ...input,
      }),
    );
    const name = `${family}:${response.taskDefinition?.revision ?? 0}`;
    revisions.push(name);
    return name;
  }

  async function createCluster(settings: Record<string, unknown> = {}): Promise<void> {
    const response = await send('/api/ecs/clusters', 'POST', {
      clusterName,
      containerInsights: 'disabled',
      ...settings,
    });
    expect(response.status, await response.clone().text()).toBe(HTTP_CREATED);
  }

  async function cleanUp(): Promise<void> {
    const { services } = await sendOk<{ services: { serviceName: string }[] }>(
      `${clusterPath}/services`,
    );
    for (const { serviceName } of services) {
      await send(`${clusterPath}/services/${serviceName}?force=true`, 'DELETE');
    }
    const { tasks } = await sendOk<{ tasks: { taskId: string }[] }>(
      `${clusterPath}/tasks?desiredStatus=RUNNING`,
    );
    if (tasks.length > 0) {
      await send(`${clusterPath}/tasks/stop`, 'POST', {
        taskIds: tasks.map((task) => task.taskId),
      });
    }
    // Refused while a service drains or a task stops
    const status = await waitUntil(
      async () => (await send(clusterPath, 'DELETE')).status,
      (value) => value !== HTTP_CONFLICT,
    );
    expect(status).toBeLessThan(HTTP_CONFLICT);
    for (const taskDefinition of revisions) {
      await getEcs().send(new DeregisterTaskDefinitionCommand({ taskDefinition }));
    }
    if (revisions.length > 0) {
      await getEcs().send(new DeleteTaskDefinitionsCommand({ taskDefinitions: revisions }));
    }
    if (hasExecutionRole) await sendOk(`/api/iam/roles/${family}`, 'DELETE');
  }

  return {
    clusterName,
    clusterPath,
    createExecutionRole,
    network,
    register,
    createCluster,
    cleanUp,
  };
}
