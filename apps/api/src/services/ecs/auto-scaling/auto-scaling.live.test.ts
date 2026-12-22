import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive } from '../../../test/live-emulator.js';
import {
  createEcsLiveFixture,
  sendOk,
  SLOW_TEST_TIMEOUT_MS,
  waitUntil,
} from '../ecs-live-fixture.js';

const CPU_METRIC = 'ECSServiceAverageCPUUtilization';
const MEMORY_METRIC = 'ECSServiceAverageMemoryUtilization';

interface AutoScaling {
  minCapacity: number;
  maxCapacity: number;
  policies: { policyName: string; metric: string; alarmNames: string[] }[];
}

function policy(policyName: string, metric: string) {
  return { policyName, metric, targetValue: 50, scaleOutCooldown: 60, scaleInCooldown: 60 };
}

describeLive('ECS service auto scaling (live)', () => {
  const fixture = createEcsLiveFixture('scaling');
  const servicePath = `${fixture.clusterPath}/services/web`;
  const autoScalingPath = `${servicePath}/auto-scaling`;

  async function readAutoScaling(): Promise<AutoScaling | null> {
    return (await sendOk<{ autoScaling: AutoScaling | null }>(autoScalingPath)).autoScaling;
  }

  async function listAlarmNames(): Promise<string[]> {
    const { alarms } = await sendOk<{ alarms: { name: string }[] }>('/api/cloudwatch/alarms');
    return alarms.map(({ name }) => name).filter((name) => name.includes(fixture.clusterName));
  }

  beforeAll(async () => {
    await fixture.createCluster();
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
      autoScaling: { minCapacity: 1, maxCapacity: 3, policies: [policy('cpu', CPU_METRIC)] },
    });
  });

  afterAll(async () => {
    await fixture.cleanUp();
  });

  it('should keep the auto scaling a service was created with', async () => {
    // Act
    const autoScaling = await readAutoScaling();

    // Assert
    expect(autoScaling).toMatchObject({
      minCapacity: 1,
      maxCapacity: 3,
      policies: [{ policyName: 'cpu', metric: CPU_METRIC }],
    });
    expect(autoScaling?.policies[0]?.alarmNames).toHaveLength(2);
  });

  it(
    'should raise the desired tasks to a higher minimum and replace the policies',
    async () => {
      // Act
      await sendOk(autoScalingPath, 'PUT', {
        minCapacity: 2,
        maxCapacity: 3,
        policies: [policy('cpu', MEMORY_METRIC), policy('processor', CPU_METRIC)],
      });
      const { desiredCount } = await waitUntil(
        async () => (await sendOk<{ service: { desiredCount: number } }>(servicePath)).service,
        (service) => service.desiredCount === 2,
      );

      // Assert
      expect(desiredCount).toBe(2);
      const { policies = [] } = (await readAutoScaling()) ?? {};
      expect(policies.map(({ policyName, metric }) => [policyName, metric]).sort()).toEqual([
        ['cpu', MEMORY_METRIC],
        ['processor', CPU_METRIC],
      ]);
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it('should remove the policies and their alarms with the service', async () => {
    // Act
    await sendOk(`${servicePath}?force=true`, 'DELETE');

    // Assert
    expect(await readAutoScaling()).toBeNull();
    expect(await listAlarmNames()).toEqual([]);
  });
});
