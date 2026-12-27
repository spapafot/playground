import {
  CreateClusterCommand,
  DeleteClusterCommand,
  DeleteTaskDefinitionsCommand,
  DeregisterTaskDefinitionCommand,
  ECSClient,
  ListTasksCommand,
  RegisterTaskDefinitionCommand,
  StopTaskCommand,
} from '@aws-sdk/client-ecs';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createEventBridgeLiveHelpers } from '../eventbridge-live-helpers.js';
import type { CreatedRule } from './rule-service.js';

const BUSYBOX_IMAGE = 'public.ecr.aws/docker/library/busybox:latest';
const RULES_PATH = '/api/eventbridge/buses/default/rules';
const TASK_WAIT = { timeout: 30_000, interval: 500 };
const TEST_TIMEOUT_MS = 60_000;

describeLive('Rules with an ECS target against the live emulator', () => {
  const live = createEventBridgeLiveHelpers(liveApp());
  const name = uniqueName('lc-evt-ecs');
  const config = loadConfig();
  const getEcs = new ClientFactory(config, new EmulatorConnection(config)).provider(
    'ecs-live-rules',
    (baseConfig) => new ECSClient(baseConfig),
  );
  let clusterArn = '';
  let taskDefinitionArn = '';

  async function listTaskArns(): Promise<string[]> {
    const pages = await Promise.all(
      (['RUNNING', 'STOPPED'] as const).map((desiredStatus) =>
        getEcs().send(new ListTasksCommand({ cluster: name, desiredStatus })),
      ),
    );
    return pages.flatMap((page) => page.taskArns ?? []);
  }

  beforeAll(async () => {
    const { cluster } = await getEcs().send(new CreateClusterCommand({ clusterName: name }));
    clusterArn = cluster?.clusterArn ?? '';
    const { taskDefinition } = await getEcs().send(
      new RegisterTaskDefinitionCommand({
        family: name,
        requiresCompatibilities: ['FARGATE'],
        networkMode: 'awsvpc',
        cpu: '256',
        memory: '512',
        containerDefinitions: [{ name: 'app', image: BUSYBOX_IMAGE, command: ['true'] }],
      }),
    );
    taskDefinitionArn = taskDefinition?.taskDefinitionArn ?? '';
  });

  afterAll(async () => {
    await live.send('DELETE', `${RULES_PATH}/${name}`);
    await live.deleteRole(name);
    for (const task of await listTaskArns()) {
      await getEcs().send(new StopTaskCommand({ cluster: name, task }));
    }
    await vi.waitFor(() => getEcs().send(new DeleteClusterCommand({ cluster: name })), TASK_WAIT);
    await getEcs().send(new DeregisterTaskDefinitionCommand({ taskDefinition: taskDefinitionArn }));
    await getEcs().send(new DeleteTaskDefinitionsCommand({ taskDefinitions: [taskDefinitionArn] }));
  });

  it(
    'should run the latest revision when the target names the task definition without one',
    async () => {
      // Arrange
      const familyArn = taskDefinitionArn.replace(/:\d+$/, '');
      const { subnets } = await live.sendJson<{ subnets: { subnetId: string }[] }>(
        'GET',
        '/api/ec2/network/subnets',
      );
      const roleArn = await live.createRole(name, 'events', {
        targetArns: [clusterArn],
        taskDefinitionArns: [familyArn],
      });
      const created = await live.sendJson<CreatedRule>(
        'POST',
        RULES_PATH,
        {
          name,
          state: 'ENABLED',
          eventPattern: JSON.stringify({ source: [name] }),
          targets: [
            {
              arn: clusterArn,
              roleArn,
              ecsTask: {
                taskDefinitionArn: familyArn,
                launchType: 'FARGATE',
                taskCount: 1,
                subnets: subnets.slice(0, 1).map(({ subnetId }) => subnetId),
                securityGroups: [],
                assignPublicIp: true,
              },
            },
          ],
        },
        201,
      );
      expect(created.targetError).toBeNull();

      // Act
      await live.sendJson('POST', '/api/eventbridge/events', {
        entries: [{ eventBusName: 'default', source: name, detailType: 'Run', detail: '{}' }],
      });

      // Assert
      await vi.waitFor(async () => expect(await listTaskArns()).toHaveLength(1), TASK_WAIT);
    },
    TEST_TIMEOUT_MS,
  );
});
