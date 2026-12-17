import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createEventBridgeLiveHelpers } from '../eventbridge-live-helpers.js';

const DELIVERY_TIMEOUT_MS = 40_000;
const SECONDS_AHEAD = 3;
const MILLISECONDS = 1000;
const LOCAL_DATE_TIME_LENGTH = 'YYYY-MM-DDThh:mm:ss'.length;

describeLive('EventBridge Scheduler against the live emulator', () => {
  const live = createEventBridgeLiveHelpers(liveApp());
  const groupName = uniqueName('lc-evt-group');
  const queueName = uniqueName('lc-evt-sched');
  const roleName = uniqueName('lc-evt-sched');
  const schedulePath = (name: string) => `/api/eventbridge/schedules/${groupName}/${name}`;
  let queueArn = '';
  let roleArn = '';

  const settings = (changes: object = {}) => ({
    scheduleExpression: 'rate(1 hour)',
    timeZone: 'UTC',
    flexibleWindowMinutes: null,
    state: 'ENABLED',
    actionAfterCompletion: 'NONE',
    target: {
      arn: queueArn,
      roleArn,
      input: '{"from":"<aws.scheduler.schedule-arn>"}',
      maximumRetryAttempts: 1,
      maximumEventAgeInSeconds: 60,
    },
    ...changes,
  });
  const create = (name: string, changes: object = {}) =>
    live.sendJson<{ arn: string }>(
      'POST',
      '/api/eventbridge/schedules',
      { name, groupName, ...settings(changes) },
      201,
    );

  beforeAll(async () => {
    queueArn = await live.createQueue(queueName);
    roleArn = await live.createRole(roleName, 'scheduler', { targetArns: [queueArn] });
    await live.sendJson(
      'POST',
      '/api/eventbridge/schedule-groups',
      { name: groupName, tags: { purpose: 'test' } },
      201,
    );
  });

  afterAll(async () => {
    // Deletes the schedules in the group too
    await live.send('DELETE', `/api/eventbridge/schedule-groups/${groupName}`);
    await live.deleteQueue(queueName);
    await live.deleteRole(roleName);
  });

  it('should return a group with its tags', async () => {
    const { scheduleGroup } = await live.sendJson<{ scheduleGroup: object }>(
      'GET',
      `/api/eventbridge/schedule-groups/${groupName}`,
    );

    expect(scheduleGroup).toMatchObject({
      name: groupName,
      state: 'ACTIVE',
      isDefault: false,
      tags: { purpose: 'test' },
    });
  });

  it(
    'should deliver a one-time schedule with a role Playground created, then delete it',
    async () => {
      // Arrange
      const runsAt = new Date(Date.now() + SECONDS_AHEAD * MILLISECONDS)
        .toISOString()
        .slice(0, LOCAL_DATE_TIME_LENGTH);

      // Act
      const { arn } = await create('once', {
        scheduleExpression: `at(${runsAt})`,
        actionAfterCompletion: 'DELETE',
      });
      const messages = await live.receiveMessages(queueName);

      // Assert
      expect(messages.map(({ body }) => JSON.parse(body))).toEqual([{ from: arn }]);
      await expect
        .poll(async () => (await live.send('GET', schedulePath('once'))).status, { timeout: 5000 })
        .toBe(404);
    },
    DELIVERY_TIMEOUT_MS,
  );

  it('should store, edit, disable and list a recurring schedule', async () => {
    // Arrange
    await create('hourly');
    const changes = settings({
      scheduleExpression: 'cron(0 8 ? * MON *)',
      timeZone: 'Europe/Athens',
      flexibleWindowMinutes: 15,
      description: 'Every Monday',
    });

    // Act
    await live.sendJson('PUT', schedulePath('hourly'), changes);
    await live.sendJson('POST', `${schedulePath('hourly')}/disable`, undefined, 204);

    // Assert
    const { schedule: stored } = await live.sendJson<{ schedule: object }>(
      'GET',
      schedulePath('hourly'),
    );
    expect(stored).toMatchObject({
      state: 'DISABLED',
      description: 'Every Monday',
      timeZone: 'Europe/Athens',
      flexibleWindowMinutes: 15,
      target: { arn: queueArn, kind: 'sqs', maximumRetryAttempts: 1 },
    });
    const { schedules } = await live.sendJson<{ schedules: Array<{ name: string }> }>(
      'GET',
      `/api/eventbridge/schedules?group=${groupName}`,
    );
    expect(schedules.map(({ name }) => name)).toContain('hourly');
  });

  it('should refuse to delete the default group', async () => {
    const response = await live.send('DELETE', '/api/eventbridge/schedule-groups/default');

    expect(response.status).toBe(400);
  });
});
