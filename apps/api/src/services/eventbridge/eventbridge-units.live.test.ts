import {
  EventBridgeClient,
  ListTargetsByRuleCommand,
  PutRuleCommand,
  PutTargetsCommand,
  RemoveTargetsCommand,
  type Target,
} from '@aws-sdk/client-eventbridge';
import {
  CreatePipeCommand,
  DescribePipeCommand,
  PipesClient,
  UpdatePipeCommand,
} from '@aws-sdk/client-pipes';
import {
  CreateScheduleCommand,
  type CreateScheduleCommandInput,
  GetScheduleCommand,
  SchedulerClient,
  UpdateScheduleCommand,
} from '@aws-sdk/client-scheduler';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import { createEventBridgeLiveHelpers } from './eventbridge-live-helpers.js';

const HTTP_OK = 200;
const HTTP_CONFLICT = 409;
const POLL_INTERVAL_MS = 250;
const POLL_ATTEMPTS = 40;

interface RefusedSave {
  error: { message: string };
}

/**
 * Settings that only make sense together are saved as the form shows them, or not at all: a target
 * with its role, input, retry policy and dead-letter queue, a cron expression with its time zone,
 * and a start date with its end date.
 */
describeLive('EventBridge settings that belong together, against the live emulator', () => {
  const live = createEventBridgeLiveHelpers(liveApp());
  const prefix = uniqueName('lc-eve-units');
  const queueNames = [`${prefix}-a`, `${prefix}-b`];
  const config = loadConfig();
  const clients = new ClientFactory(config, new EmulatorConnection(config));
  const eventbridge = clients.provider('eventbridge-units', (base) => new EventBridgeClient(base));
  const pipes = clients.provider('pipes-units', (base) => new PipesClient(base));
  const scheduler = clients.provider('scheduler-units', (base) => new SchedulerClient(base));
  let queueArn = '';
  let otherQueueArn = '';
  let scheduleRoleArn = '';
  let pipeRoleArn = '';

  beforeAll(async () => {
    [queueArn = '', otherQueueArn = ''] = await Promise.all(queueNames.map(live.createQueue));
    const targetArns = [queueArn, otherQueueArn];
    scheduleRoleArn = await live.createRole(`${prefix}-schedule`, 'scheduler', { targetArns });
    pipeRoleArn = await live.createRole(`${prefix}-pipe`, 'pipes', {
      sourceArns: [queueArn],
      targetArns,
    });
  });

  afterAll(async () => {
    await Promise.all(queueNames.map(live.deleteQueue));
    await live.deleteRole(`${prefix}-schedule`);
    await live.deleteRole(`${prefix}-pipe`);
  });

  async function putRule(name: string, target: Target): Promise<void> {
    const EventPattern = JSON.stringify({ source: [prefix] });
    await eventbridge().send(new PutRuleCommand({ Name: name, EventPattern }));
    await eventbridge().send(new PutTargetsCommand({ Rule: name, Targets: [target] }));
  }

  async function readTargets(name: string): Promise<Target[] | undefined> {
    return (await eventbridge().send(new ListTargetsByRuleCommand({ Rule: name }))).Targets;
  }

  function saveRule(name: string, targets: object[], openedTargets: object[]) {
    const loaded = {
      state: 'ENABLED',
      eventPattern: JSON.stringify({ source: [prefix] }),
      targets: openedTargets,
    };
    return live.send('PUT', `/api/eventbridge/buses/default/rules/${name}`, {
      ...loaded,
      targets,
      loaded,
    });
  }

  it('should save another target of a rule without the settings of the old one', async () => {
    // Arrange: somebody else gives the target an input and a retry policy meanwhile
    const name = `${prefix}-other`;
    const opened = { id: 'a', arn: queueArn };
    const edited = { id: 'a', arn: otherQueueArn };
    const elsewhere = {
      Id: 'a',
      Arn: queueArn,
      Input: '{"a":1}',
      RetryPolicy: { MaximumRetryAttempts: 7, MaximumEventAgeInSeconds: 600 },
      DeadLetterConfig: { Arn: otherQueueArn },
    };
    await putRule(name, elsewhere);
    try {
      // Act
      const refused = await saveRule(name, [edited], [opened]);
      const afterRefusal = await readTargets(name);
      const saved = await saveRule(
        name,
        [edited],
        [
          {
            ...opened,
            input: { type: 'constant', text: '{"a":1}' },
            maximumRetryAttempts: 7,
            maximumEventAgeInSeconds: 600,
            deadLetterQueueArn: otherQueueArn,
          },
        ],
      );

      // Assert
      expect([refused.status, saved.status]).toEqual([HTTP_CONFLICT, HTTP_OK]);
      expect(afterRefusal).toEqual([elsewhere]);
      expect(await readTargets(name)).toEqual([{ Id: 'a', Arn: otherQueueArn }]);
    } finally {
      await live.send('DELETE', `/api/eventbridge/buses/default/rules/${name}`);
    }
  });

  it('should say that a target was removed, and add it again only on purpose', async () => {
    // Arrange
    const name = `${prefix}-removed`;
    const opened = { id: 'a', arn: queueArn };
    const edited = { ...opened, maximumRetryAttempts: 3 };
    await putRule(name, { Id: 'a', Arn: queueArn });
    await eventbridge().send(new RemoveTargetsCommand({ Rule: name, Ids: ['a'] }));
    try {
      // Act
      const refused = await saveRule(name, [edited], [opened]);
      const { error } = (await refused.json()) as RefusedSave;
      const afterRefusal = await readTargets(name);
      const saved = await saveRule(name, [edited], []);

      // Assert
      expect([refused.status, saved.status]).toEqual([HTTP_CONFLICT, HTTP_OK]);
      expect(error.message).toContain(`The target ${queueArn} was removed`);
      expect(afterRefusal).toEqual([]);
      expect(await readTargets(name)).toMatchObject([
        { Id: 'a', Arn: queueArn, RetryPolicy: { MaximumRetryAttempts: 3 } },
      ]);
    } finally {
      await live.send('DELETE', `/api/eventbridge/buses/default/rules/${name}`);
    }
  });

  it('should not put the settings of the form on a target that replaced its own', async () => {
    // Arrange
    const name = `${prefix}-replaced`;
    const opened = { id: 'a', arn: queueArn };
    const replacement = { Id: 'a', Arn: otherQueueArn };
    await putRule(name, replacement);
    try {
      // Act
      const refused = await saveRule(name, [{ ...opened, maximumRetryAttempts: 3 }], [opened]);
      const { error } = (await refused.json()) as RefusedSave;

      // Assert
      expect(refused.status).toBe(HTTP_CONFLICT);
      expect(error.message).toContain(`The target ${queueArn} was replaced`);
      expect(await readTargets(name)).toEqual([replacement]);
    } finally {
      await live.send('DELETE', `/api/eventbridge/buses/default/rules/${name}`);
    }
  });

  it('should save the target, the cron schedule and the dates of a schedule as one each', async () => {
    // Arrange
    const schedulePath = `/api/eventbridge/schedules/default/${prefix}`;
    const settings: CreateScheduleCommandInput = {
      Name: prefix,
      GroupName: 'default',
      ScheduleExpression: 'cron(0 2 * * ? *)',
      ScheduleExpressionTimezone: 'UTC',
      FlexibleTimeWindow: { Mode: 'OFF' },
      State: 'ENABLED',
      ActionAfterCompletion: 'NONE',
      StartDate: new Date('2040-01-01T00:00:00Z'),
      EndDate: new Date('2040-02-01T00:00:00Z'),
      Target: { Arn: queueArn, RoleArn: scheduleRoleArn },
    };
    const RetryPolicy = { MaximumRetryAttempts: 7, MaximumEventAgeInSeconds: 600 };
    const target = {
      arn: queueArn,
      roleArn: scheduleRoleArn,
      maximumRetryAttempts: 185,
      maximumEventAgeInSeconds: 86400,
    };
    const loaded = {
      scheduleExpression: 'cron(0 2 * * ? *)',
      timeZone: 'UTC',
      flexibleWindowMinutes: null,
      state: 'ENABLED',
      actionAfterCompletion: 'NONE',
      startAt: '2040-01-01T00:00:00.000Z',
      endAt: '2040-02-01T00:00:00.000Z',
      target,
    };
    const reopened = {
      ...loaded,
      scheduleExpression: 'cron(0 5 * * ? *)',
      endAt: '2040-03-01T00:00:00.000Z',
      target: { ...target, maximumRetryAttempts: 7, maximumEventAgeInSeconds: 600 },
    };
    const edits = {
      timeZone: { timeZone: 'Europe/Athens' },
      startAt: { startAt: '2040-01-15T00:00:00.000Z' },
      target: { target: { ...target, arn: otherQueueArn } },
    };
    const save = (changes: object, opened: object) =>
      live.send('PUT', schedulePath, { ...opened, ...changes, loaded: opened });
    await scheduler().send(new CreateScheduleCommand(settings));
    try {
      await scheduler().send(
        new UpdateScheduleCommand({
          ...settings,
          ScheduleExpression: reopened.scheduleExpression,
          EndDate: new Date(reopened.endAt),
          Target: { Arn: queueArn, RoleArn: scheduleRoleArn, RetryPolicy },
        }),
      );

      // Act
      const refused = [
        await save(edits.timeZone, loaded),
        await save(edits.startAt, loaded),
        await save(edits.target, loaded),
      ];
      const shown = { ...loaded, ...edits.timeZone, ...edits.startAt, ...edits.target };
      const saved = await save(shown, reopened);

      // Assert
      expect(refused.map(({ status }) => status)).toEqual([
        HTTP_CONFLICT,
        HTTP_CONFLICT,
        HTTP_CONFLICT,
      ]);
      expect(saved.status).toBe(HTTP_OK);
      const stored = await scheduler().send(
        new GetScheduleCommand({ GroupName: 'default', Name: prefix }),
      );
      expect(stored).toMatchObject({
        ScheduleExpression: loaded.scheduleExpression,
        ScheduleExpressionTimezone: 'Europe/Athens',
        StartDate: new Date(edits.startAt.startAt),
        EndDate: new Date(loaded.endAt),
        Target: {
          Arn: otherQueueArn,
          RoleArn: scheduleRoleArn,
          RetryPolicy: { MaximumRetryAttempts: 185, MaximumEventAgeInSeconds: 86400 },
        },
      });
    } finally {
      await live.send('DELETE', schedulePath);
    }
  });

  it('should save another target of a pipe without the settings of the old one', async () => {
    // Arrange: somebody else gives the target an input template meanwhile
    const pipePath = `/api/eventbridge/pipes/${prefix}`;
    const readPipe = () => pipes().send(new DescribePipeCommand({ Name: prefix }));
    const waitForPipe = async () => {
      for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
        if ((await readPipe()).CurrentState === 'STOPPED') return;
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      }
      throw new Error(`The pipe ${prefix} did not stop.`);
    };
    await pipes().send(
      new CreatePipeCommand({
        Name: prefix,
        DesiredState: 'STOPPED',
        Source: queueArn,
        SourceParameters: { SqsQueueParameters: { BatchSize: 5 } },
        Target: queueArn,
        RoleArn: pipeRoleArn,
      }),
    );
    try {
      await waitForPipe();
      const loaded = {
        source: { batchSize: 5 },
        filters: [],
        target: { arn: queueArn, waitsForResponse: false },
        roleArn: pipeRoleArn,
      };
      await pipes().send(
        new UpdatePipeCommand({
          Name: prefix,
          RoleArn: pipeRoleArn,
          TargetParameters: { InputTemplate: '{"id":<$.messageId>}' },
        }),
      );
      await waitForPipe();
      const edited = { ...loaded, target: { arn: otherQueueArn } };

      // Act
      const refused = await live.send('PUT', pipePath, { ...edited, loaded });
      const afterRefusal = await readPipe();
      const reopened = {
        ...loaded,
        target: { ...loaded.target, inputTemplate: '{"id":<$.messageId>}' },
      };
      const saved = await live.send('PUT', pipePath, { ...edited, loaded: reopened });
      await waitForPipe();

      // Assert
      expect([refused.status, saved.status]).toEqual([HTTP_CONFLICT, HTTP_OK]);
      expect(afterRefusal.Target).toBe(queueArn);
      const stored = await readPipe();
      expect(stored.Target).toBe(otherQueueArn);
      expect(stored.TargetParameters?.InputTemplate ?? '').toBe('');
    } finally {
      await live.send('DELETE', pipePath);
    }
  });
});
