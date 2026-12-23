import {
  AutoScalingClient,
  CreateAutoScalingGroupCommand,
  DeleteAutoScalingGroupCommand,
  DescribeAutoScalingGroupsCommand,
  DescribeWarmPoolCommand,
  PutLifecycleHookCommand,
  PutWarmPoolCommand,
} from '@aws-sdk/client-auto-scaling';
import {
  CreateLaunchTemplateCommand,
  DeleteLaunchTemplateCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';

const WAIT = { timeout: 20_000, interval: 250 };
const TEST_TIMEOUT_MS = 60_000;
/** Longer than it takes the emulator to terminate an instance. */
const SETTLE_MS = 2_000;

const app = liveApp();
const config = loadConfig();
const factory = new ClientFactory(config, new EmulatorConnection(config));
const getEc2 = factory.provider('scale-in-ec2', (base) => new EC2Client(base));
const getAutoScaling = factory.provider('scale-in-asg', (base) => new AutoScalingClient(base));

const hookGroup = uniqueName('lc-ec2s-hook');
const poolGroup = uniqueName('lc-ec2s-pool');
let launchTemplateId = '';

function resize(name: string, desiredCapacity: number) {
  return app.request(`/api/ec2/auto-scaling-groups/${name}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ minSize: 0, maxSize: 3, desiredCapacity }),
  });
}

/** Lifecycle states by instance ID. */
async function groupStates(name: string): Promise<Record<string, string>> {
  const { AutoScalingGroups: groups } = await getAutoScaling().send(
    new DescribeAutoScalingGroupsCommand({ AutoScalingGroupNames: [name] }),
  );
  return Object.fromEntries(
    (groups?.[0]?.Instances ?? []).map((item) => [item.InstanceId, item.LifecycleState]),
  );
}

async function poolStates(name: string): Promise<Record<string, string>> {
  const { Instances: instances } = await getAutoScaling().send(
    new DescribeWarmPoolCommand({ AutoScalingGroupName: name }),
  );
  return Object.fromEntries(
    (instances ?? []).map((item) => [item.InstanceId, item.LifecycleState]),
  );
}

async function ec2States(instanceIds: string[]): Promise<Record<string, string>> {
  const { Reservations: reservations } = await getEc2().send(
    new DescribeInstancesCommand({ InstanceIds: instanceIds }),
  );
  return Object.fromEntries(
    (reservations ?? [])
      .flatMap((item) => item.Instances ?? [])
      .map((item) => [item.InstanceId, item.State?.Name]),
  );
}

async function waitForInService(name: string, count: number): Promise<string[]> {
  return vi.waitFor(async () => {
    const states = await groupStates(name);
    const ready = Object.keys(states).filter((instanceId) => states[instanceId] === 'InService');
    expect(ready).toHaveLength(count);
    return ready;
  }, WAIT);
}

async function createGroup(name: string): Promise<void> {
  await getAutoScaling().send(
    new CreateAutoScalingGroupCommand({
      AutoScalingGroupName: name,
      LaunchTemplate: { LaunchTemplateId: launchTemplateId, Version: '1' },
      MinSize: 0,
      MaxSize: 3,
      DesiredCapacity: 2,
      AvailabilityZones: ['us-east-1a'],
    }),
  );
}

// Auto Scaling, not the API, decides what happens to an instance that leaves the group
describeLive('Scale-in of an EC2 Auto Scaling group against the emulator', () => {
  beforeAll(async () => {
    const images = await getEc2().send(
      new DescribeImagesCommand({
        Owners: ['amazon'],
        Filters: [
          { Name: 'name', Values: ['al2023-ami-2023*'] },
          { Name: 'architecture', Values: ['x86_64'] },
        ],
      }),
    );
    const template = await getEc2().send(
      new CreateLaunchTemplateCommand({
        LaunchTemplateName: hookGroup,
        LaunchTemplateData: {
          ImageId: images.Images?.[0]?.ImageId,
          InstanceType: 't3.micro',
        },
      }),
    );
    launchTemplateId = template.LaunchTemplate?.LaunchTemplateId ?? '';
  });

  afterAll(async () => {
    for (const AutoScalingGroupName of [hookGroup, poolGroup]) {
      await getAutoScaling()
        .send(new DeleteAutoScalingGroupCommand({ AutoScalingGroupName, ForceDelete: true }))
        .catch(() => undefined);
    }
    await getEc2().send(new DeleteLaunchTemplateCommand({ LaunchTemplateId: launchTemplateId }));
  });

  it(
    'should leave an instance running that a termination hook holds',
    async () => {
      await createGroup(hookGroup);
      await getAutoScaling().send(
        new PutLifecycleHookCommand({
          AutoScalingGroupName: hookGroup,
          LifecycleHookName: 'drain',
          LifecycleTransition: 'autoscaling:EC2_INSTANCE_TERMINATING',
          HeartbeatTimeout: 120,
        }),
      );
      const instanceIds = await waitForInService(hookGroup, 2);

      const response = await resize(hookGroup, 1);

      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
      expect(response.status).toBe(204);
      expect(Object.values(await groupStates(hookGroup)).sort()).toEqual([
        'InService',
        'Terminating:Wait',
      ]);
      expect(Object.values(await ec2States(instanceIds))).toEqual(['running', 'running']);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should leave an instance usable that goes back to the warm pool',
    async () => {
      await createGroup(poolGroup);
      const instanceIds = await waitForInService(poolGroup, 2);
      await getAutoScaling().send(
        new PutWarmPoolCommand({
          AutoScalingGroupName: poolGroup,
          MinSize: 0,
          MaxGroupPreparedCapacity: 2,
          PoolState: 'Stopped',
          InstanceReusePolicy: { ReuseOnScaleIn: true },
        }),
      );

      const scaledIn = await resize(poolGroup, 1);

      const [reused = ''] = await vi.waitFor(async () => {
        const pooled = Object.keys(await poolStates(poolGroup));
        expect(pooled).toHaveLength(1);
        return pooled;
      }, WAIT);
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
      expect(scaledIn.status).toBe(204);
      expect(instanceIds).toContain(reused);
      expect(await ec2States([reused])).toEqual({ [reused]: 'stopped' });

      const scaledOut = await resize(poolGroup, 2);

      expect(scaledOut.status).toBe(204);
      expect((await waitForInService(poolGroup, 2)).sort()).toEqual([...instanceIds].sort());
    },
    TEST_TIMEOUT_MS,
  );
});
