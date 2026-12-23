import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import {
  BUSYBOX_IMAGE,
  createEcsLiveFixture,
  send,
  sendOk,
  SLOW_TEST_TIMEOUT_MS,
  waitUntil,
} from '../ecs-live-fixture.js';

// A rate of one minute can take that long to run first
const FIRST_RUN_TIMEOUT_MS = 80_000;
const TEST_TIMEOUT_MS = SLOW_TEST_TIMEOUT_MS + FIRST_RUN_TIMEOUT_MS;

interface ScheduledTask {
  ruleName: string;
  state: string;
  scheduleExpression: string;
  taskDefinition: string;
  taskCount: number;
  containerOverrides: { name: string; command?: string[] }[];
}

interface Task {
  taskId: string;
  startedBy: string | null;
}

describeLive('ECS scheduled tasks (live)', () => {
  const fixture = createEcsLiveFixture('schedule');
  const listPath = `${fixture.clusterPath}/scheduled-tasks`;
  const ruleName = `${fixture.clusterName}-tick`;
  const eventsPath = `/api/eventbridge/buses/default/rules/${ruleName}`;
  let taskDefinition = '';

  async function body(overrides: Record<string, unknown> = {}) {
    return {
      ruleName,
      description: 'Runs every minute',
      scheduleExpression: 'rate(1 minute)',
      taskDefinition,
      taskCount: 1,
      network: await fixture.network(),
      containerOverrides: [{ name: 'job', command: ['sleep', '60'] }],
      ...overrides,
    };
  }

  async function listScheduledTasks(): Promise<ScheduledTask[]> {
    return (await sendOk<{ scheduledTasks: ScheduledTask[] }>(listPath)).scheduledTasks;
  }

  beforeAll(async () => {
    await fixture.createCluster();
    taskDefinition = await fixture.register({
      containerDefinitions: [
        { name: 'job', image: BUSYBOX_IMAGE, essential: true, command: ['true'] },
      ],
    });
  });

  afterAll(async () => {
    await send(eventsPath, 'DELETE');
    await fixture.cleanUp();
  });

  it(
    'should run the tasks on schedule until the rule is turned off',
    async () => {
      // Act: without a revision, so the rule runs the latest one
      const [family] = taskDefinition.split(':');
      await sendOk(listPath, 'POST', await body({ taskDefinition: family }));
      const tasks = await waitUntil(
        async () =>
          (await sendOk<{ tasks: Task[] }>(`${fixture.clusterPath}/tasks?desiredStatus=ANY`)).tasks,
        (value) => value.length > 0,
        FIRST_RUN_TIMEOUT_MS,
      );
      await sendOk(`${eventsPath}/disable`, 'POST');

      // Assert
      expect(tasks[0]?.startedBy).toBe(`events-rule/${ruleName}`);
      expect(await listScheduledTasks()).toMatchObject([
        {
          ruleName,
          state: 'DISABLED',
          scheduleExpression: 'rate(1 minute)',
          taskDefinition: family,
          taskCount: 1,
        },
      ]);
    },
    TEST_TIMEOUT_MS,
  );

  it('should save a changed schedule and refuse a name that is taken', async () => {
    // Act
    await sendOk(
      `${listPath}/${ruleName}`,
      'PUT',
      await body({ scheduleExpression: 'cron(0 2 * * ? *)', taskCount: 3, containerOverrides: [] }),
    );
    const repeated = await send(listPath, 'POST', await body());

    // Assert
    expect(repeated.status).toBe(409);
    expect(await listScheduledTasks()).toMatchObject([
      {
        ruleName,
        state: 'DISABLED',
        scheduleExpression: 'cron(0 2 * * ? *)',
        taskDefinition,
        taskCount: 3,
        containerOverrides: [],
      },
    ]);
  });

  it('should keep nothing of a schedule that EventBridge refuses', async () => {
    // Act
    const response = await send(
      listPath,
      'POST',
      await body({ ruleName: `${ruleName}-bad`, scheduleExpression: 'cron(0 2 * * * *)' }),
    );

    // Assert
    expect(response.status).toBe(400);
    expect(await listScheduledTasks()).toHaveLength(1);
  });
});
