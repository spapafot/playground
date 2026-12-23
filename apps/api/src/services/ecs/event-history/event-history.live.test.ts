import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import {
  createEcsLiveFixture,
  send,
  sendOk,
  SLOW_TEST_TIMEOUT_MS,
  waitUntil,
} from '../ecs-live-fixture.js';

interface EventCapture {
  isOn: boolean;
  logGroupName: string;
  rules: { name: string; isDeletedWhenOff: boolean }[];
}

interface ClusterEvent {
  eventType: string;
  resourceName: string;
  status: string | null;
}

describeLive('ECS event history (live)', () => {
  const fixture = createEcsLiveFixture('events');
  const capturePath = `${fixture.clusterPath}/event-capture`;
  let logGroupName = '';

  async function readCapture(): Promise<EventCapture> {
    return (await sendOk<{ eventCapture: EventCapture }>(capturePath)).eventCapture;
  }

  async function listEvents(): Promise<ClusterEvent[]> {
    return (await sendOk<{ events: ClusterEvent[] }>(`${fixture.clusterPath}/events`)).events;
  }

  beforeAll(async () => {
    await fixture.createCluster();
    logGroupName = (await readCapture()).logGroupName;
  });

  afterAll(async () => {
    await send(capturePath, 'DELETE');
    await fixture.cleanUp();
    await send(`/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`, 'DELETE');
  });

  it('should be off for a new cluster', async () => {
    expect((await readCapture()).isOn).toBe(false);
    expect(await listEvents()).toEqual([]);
  });

  it(
    'should keep the task, service and deployment events of a service once it is on',
    async () => {
      // Arrange
      await sendOk(capturePath, 'PUT');

      // Act
      await sendOk(`${fixture.clusterPath}/services`, 'POST', {
        serviceName: 'web',
        taskDefinition: await fixture.register({}),
        desiredCount: 1,
        launchType: 'FARGATE',
        deployment: {
          minimumHealthyPercent: 100,
          maximumPercent: 200,
          circuitBreaker: { enable: true, rollback: true },
        },
        network: await fixture.network(),
      });
      const events = await waitUntil(listEvents, (value) =>
        value.some(({ status }) => status === 'SERVICE_STEADY_STATE'),
      );

      // Assert
      expect(new Set(events.map(({ eventType }) => eventType))).toEqual(
        new Set(['Task State Change', 'Service Action', 'Deployment State Change']),
      );
      expect(
        events.filter(({ eventType }) => eventType === 'Deployment State Change'),
      ).toContainEqual(expect.objectContaining({ resourceName: 'web' }));
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it('should keep a rule that got another target when it is turned off, and use it again', async () => {
    // Arrange
    const [captureRule] = (await readCapture()).rules;
    const rulePath = `/api/eventbridge/buses/default/rules/${captureRule?.name}`;
    const readTargets = async () =>
      (await sendOk<{ rule: { eventPattern: string; targets: { arn: string }[] } }>(rulePath)).rule;
    const saved = await readTargets();
    const otherArn = `${saved.targets[0]?.arn}-other`;
    await sendOk(rulePath, 'PUT', {
      state: 'ENABLED',
      eventPattern: saved.eventPattern,
      targets: [{ id: 'Target1', arn: saved.targets[0]?.arn }, { arn: otherArn }],
    });

    // Act
    await sendOk(capturePath, 'DELETE');
    const whileOff = await readTargets();
    await sendOk(capturePath, 'PUT');
    const whileOn = await readTargets();

    // Assert
    expect(whileOff.targets).toMatchObject([{ arn: otherArn }]);
    expect(whileOn.targets).toHaveLength(2);
    expect(await readCapture()).toMatchObject({
      isOn: true,
      rules: [{ name: captureRule?.name, isDeletedWhenOff: false }],
    });

    // Back to a rule of its own for the next test
    await sendOk(rulePath, 'PUT', {
      state: 'ENABLED',
      eventPattern: saved.eventPattern,
      targets: [{ arn: saved.targets[0]?.arn }],
    });
    await send(
      `/api/cloudwatch/log-groups/${encodeURIComponent(`${logGroupName}-other`)}`,
      'DELETE',
    );
  });

  it(
    'should be off without its log group, and make it again when it is turned on',
    async () => {
      // Arrange
      const [captureRule] = (await readCapture()).rules;
      await sendOk(`/api/eventbridge/buses/default/rules/${captureRule?.name}/disable`, 'POST');
      await sendOk(`/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`, 'DELETE');

      // Act
      const { isOn: wasOn } = await readCapture();
      await sendOk(capturePath, 'PUT');

      // Assert
      expect(wasOn).toBe(false);
      expect(await readCapture()).toMatchObject({
        isOn: true,
        rules: [{ name: captureRule?.name }],
      });
      await sendOk(`${fixture.clusterPath}/services/web`, 'PATCH', { desiredCount: 2 });
      await waitUntil(listEvents, (events) => events.length > 0);
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it('should keep the saved events when it is turned off', async () => {
    // Act
    await sendOk(capturePath, 'DELETE');

    // Assert
    expect(await readCapture()).toEqual({ isOn: false, logGroupName, rules: [] });
    expect((await listEvents()).length).toBeGreaterThan(0);
  });
});
