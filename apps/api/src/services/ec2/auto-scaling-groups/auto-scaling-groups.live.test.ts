import {
  AutoScalingClient,
  DeleteAutoScalingGroupCommand,
  DescribeAutoScalingGroupsCommand,
  DescribeLoadBalancerTargetGroupsCommand,
} from '@aws-sdk/client-auto-scaling';
import {
  CreateLaunchTemplateCommand,
  DeleteLaunchTemplateCommand,
  DeleteVolumeCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DescribeSubnetsCommand,
  DescribeVolumesCommand,
  DetachVolumeCommand,
  EC2Client,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import {
  CreateTargetGroupCommand,
  DeleteTargetGroupCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type {
  AutoScalingGroupSummary,
  LaunchTemplateOption,
  LaunchTemplateVersionSummary,
  ScalingActivitySummary,
} from './auto-scaling-groups-service.js';
import type { ScalingPolicySummary } from './scaling-policies-service.js';
import type { TargetGroupOption } from './target-group-options.js';

const NAME_PREFIX = 'lc-ec2-asg';
const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
// t3.micro is offered in us-east-1a and us-east-1b only, so the group stays in those zones
const INSTANCE_TYPE = 't3.micro';
const ZONES = ['us-east-1a', 'us-east-1b'];
const STATE_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 250;
const CLEANUP_PAUSE_MS = 1500;
const SCALING_TIMEOUT_MS = 40_000;

const app = liveApp();
const config = loadConfig();
const factory = new ClientFactory(config, new EmulatorConnection(config));
const getEc2 = factory.provider('ec2-asg-live', (base) => new EC2Client(base));
const getAutoScaling = factory.provider('ec2-asg-live-as', (base) => new AutoScalingClient(base));
const getElbv2 = factory.provider(
  'ec2-asg-live-elbv2',
  (base) => new ElasticLoadBalancingV2Client(base),
);

const groupName = uniqueName(NAME_PREFIX);
let launchTemplateId = '';
let targetGroupArn = '';
let subnetIds: string[] = [];
let vpcId = '';
const seenInstanceIds = new Set<string>();

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function send(path: string, method: string, body?: unknown) {
  return app.request(`/api/ec2/auto-scaling-groups${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function getJson<Body>(path: string): Promise<Body> {
  const response = await send(path, 'GET');
  expect(response.status).toBe(HTTP_OK);
  return (await response.json()) as Body;
}

async function getGroup(): Promise<AutoScalingGroupSummary> {
  const { autoScalingGroup } = await getJson<{ autoScalingGroup: AutoScalingGroupSummary }>(
    `/${encodeURIComponent(groupName)}`,
  );
  autoScalingGroup.instances.forEach((instance) => seenInstanceIds.add(instance.instanceId));
  return autoScalingGroup;
}

async function waitForGroup(
  matches: (group: AutoScalingGroupSummary) => boolean,
): Promise<AutoScalingGroupSummary> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const group = await getGroup();
    if (matches(group) || Date.now() > deadline) return group;
    await sleep(POLL_INTERVAL_MS);
  }
}

function runningCount(group: AutoScalingGroupSummary): number {
  return group.instances.filter(
    (instance) => instance.lifecycleState === 'InService' && instance.ec2State === 'running',
  ).length;
}

async function rootVolumesOf(instanceIds: readonly string[]): Promise<string[]> {
  if (instanceIds.length === 0) return [];
  const response = await getEc2().send(
    new DescribeInstancesCommand({ Filters: [{ Name: 'instance-id', Values: [...instanceIds] }] }),
  );
  return (response.Reservations ?? [])
    .flatMap((reservation) => reservation.Instances ?? [])
    .flatMap((instance) => instance.BlockDeviceMappings ?? [])
    .flatMap((mapping) => (mapping.Ebs?.VolumeId ? [mapping.Ebs.VolumeId] : []));
}

async function existingVolumes(volumeIds: readonly string[]): Promise<string[]> {
  if (volumeIds.length === 0) return [];
  const response = await getEc2().send(
    new DescribeVolumesCommand({ Filters: [{ Name: 'volume-id', Values: [...volumeIds] }] }),
  );
  return (response.Volumes ?? []).flatMap((volume) => (volume.VolumeId ? [volume.VolumeId] : []));
}

async function findAl2023Image(): Promise<string> {
  const response = await getEc2().send(
    new DescribeImagesCommand({
      Owners: ['amazon'],
      Filters: [
        { Name: 'name', Values: ['al2023-ami-2023*'] },
        { Name: 'architecture', Values: ['x86_64'] },
      ],
    }),
  );
  const imageId = response.Images?.[0]?.ImageId;
  if (!imageId) throw new Error('The emulator has no Amazon Linux 2023 x86_64 AMI.');
  return imageId;
}

async function cleanUpInstances(): Promise<void> {
  const instanceIds = [...seenInstanceIds];
  if (instanceIds.length === 0) return;
  await getEc2().send(new TerminateInstancesCommand({ InstanceIds: instanceIds }));
  await sleep(CLEANUP_PAUSE_MS);
  const volumeIds = await existingVolumes(await rootVolumesOf(instanceIds));
  for (const volumeId of volumeIds) {
    await getEc2()
      .send(new DetachVolumeCommand({ VolumeId: volumeId }))
      .catch(() => undefined);
  }
  if (volumeIds.length > 0) await sleep(CLEANUP_PAUSE_MS);
  for (const volumeId of volumeIds) {
    await getEc2().send(new DeleteVolumeCommand({ VolumeId: volumeId }));
  }
}

describeLive('EC2 Auto Scaling groups against the emulator', () => {
  beforeAll(async () => {
    const subnets = await getEc2().send(
      new DescribeSubnetsCommand({
        Filters: [
          { Name: 'default-for-az', Values: ['true'] },
          { Name: 'availability-zone', Values: ZONES },
        ],
      }),
    );
    subnetIds = (subnets.Subnets ?? []).flatMap((subnet) =>
      subnet.SubnetId ? [subnet.SubnetId] : [],
    );
    vpcId = subnets.Subnets?.[0]?.VpcId ?? '';
    const template = await getEc2().send(
      new CreateLaunchTemplateCommand({
        LaunchTemplateName: uniqueName(NAME_PREFIX),
        VersionDescription: 'first version',
        LaunchTemplateData: { ImageId: await findAl2023Image(), InstanceType: INSTANCE_TYPE },
      }),
    );
    launchTemplateId = template.LaunchTemplate?.LaunchTemplateId ?? '';
    const targetGroup = await getElbv2().send(
      new CreateTargetGroupCommand({
        Name: uniqueName('lc-ec2-asg-tg').slice(0, 32),
        Protocol: 'HTTP',
        Port: 80,
        VpcId: vpcId,
        TargetType: 'instance',
      }),
    );
    targetGroupArn = targetGroup.TargetGroups?.[0]?.TargetGroupArn ?? '';
  });

  afterAll(async () => {
    // The tests delete through the API; this cleans up when one failed half-way
    const groups = await getAutoScaling().send(
      new DescribeAutoScalingGroupsCommand({ AutoScalingGroupNames: [groupName] }),
    );
    if ((groups.AutoScalingGroups ?? []).length > 0) {
      await getAutoScaling().send(
        new DeleteAutoScalingGroupCommand({ AutoScalingGroupName: groupName, ForceDelete: true }),
      );
    }
    await cleanUpInstances();
    if (targetGroupArn) {
      await getElbv2().send(new DeleteTargetGroupCommand({ TargetGroupArn: targetGroupArn }));
    }
    if (launchTemplateId) {
      await getEc2().send(new DeleteLaunchTemplateCommand({ LaunchTemplateId: launchTemplateId }));
    }
  });

  it('should offer the launch template, its versions and the target group', async () => {
    const { launchTemplates } = await getJson<{ launchTemplates: LaunchTemplateOption[] }>(
      '/options/launch-templates',
    );
    const { versions } = await getJson<{ versions: LaunchTemplateVersionSummary[] }>(
      `/options/launch-templates/${launchTemplateId}/versions`,
    );
    const { targetGroups } = await getJson<{ targetGroups: TargetGroupOption[] }>(
      '/options/target-groups',
    );

    expect(launchTemplates.map((template) => template.launchTemplateId)).toContain(
      launchTemplateId,
    );
    expect(versions).toEqual([
      expect.objectContaining({
        versionNumber: 1,
        defaultVersion: true,
        versionDescription: 'first version',
        instanceType: INSTANCE_TYPE,
      }),
    ]);
    expect(targetGroups.find((group) => group.targetGroupArn === targetGroupArn)).toMatchObject({
      targetType: 'instance',
      vpcId,
      loadBalancers: [],
    });
  });

  it('should create the group with a target group, tags and a policy, then launch', async () => {
    const response = await send('', 'POST', {
      name: groupName,
      launchTemplateId,
      launchTemplateVersion: '$Default',
      subnetIds,
      targetGroupArns: [targetGroupArn],
      healthCheckType: 'ELB',
      healthCheckGracePeriod: 60,
      minSize: 0,
      maxSize: 2,
      desiredCapacity: 1,
      tags: [
        { key: 'Name', value: `${groupName}-instance`, propagateAtLaunch: true },
        { key: 'team', value: 'playground', propagateAtLaunch: false },
      ],
      scalingPolicy: {
        policyType: 'TargetTrackingScaling',
        policyName: 'Target Tracking Policy',
        metricType: 'ASGAverageCPUUtilization',
        targetValue: 50,
        instanceWarmup: 300,
        disableScaleIn: false,
      },
    });
    const running = await waitForGroup((group) => runningCount(group) === 1);
    const { activities } = await getJson<{ activities: ScalingActivitySummary[] }>(
      `/${encodeURIComponent(groupName)}/activities`,
    );
    const { policies } = await getJson<{ policies: ScalingPolicySummary[] }>(
      `/${encodeURIComponent(groupName)}/policies`,
    );
    const attached = await getAutoScaling().send(
      new DescribeLoadBalancerTargetGroupsCommand({ AutoScalingGroupName: groupName }),
    );

    expect(response.status).toBe(HTTP_CREATED);
    expect(running).toMatchObject({
      name: groupName,
      minSize: 0,
      maxSize: 2,
      desiredCapacity: 1,
      healthCheckType: 'ELB',
      healthCheckGracePeriod: 60,
      launchTemplate: { launchTemplateId, version: '$Default' },
      targetGroupArns: [targetGroupArn],
      tags: expect.arrayContaining([
        { key: 'team', value: 'playground', propagateAtLaunch: false },
      ]),
    });
    expect([...running.subnetIds].sort()).toEqual([...subnetIds].sort());
    expect(activities[0]?.description).toMatch(/^Launching a new EC2 instance: i-/);
    expect(policies).toEqual([
      expect.objectContaining({
        policyName: 'Target Tracking Policy',
        policyType: 'TargetTrackingScaling',
        estimatedInstanceWarmup: 300,
        targetTracking: expect.objectContaining({
          metricType: 'ASGAverageCPUUtilization',
          targetValue: 50,
        }),
      }),
    ]);
    expect(attached.LoadBalancerTargetGroups?.[0]?.LoadBalancerTargetGroupARN).toBe(targetGroupArn);
  });

  it(
    'should scale out, then scale in and delete the scaled-in root volume',
    async () => {
      const grow = await send(`/${encodeURIComponent(groupName)}`, 'PATCH', {
        minSize: 0,
        maxSize: 2,
        desiredCapacity: 2,
      });
      const twoRunning = await waitForGroup((group) => runningCount(group) === 2);
      const before = twoRunning.instances.map((instance) => instance.instanceId);
      const volumesBefore = await rootVolumesOf(before);

      const shrink = await send(`/${encodeURIComponent(groupName)}`, 'PATCH', {
        minSize: 0,
        maxSize: 2,
        desiredCapacity: 1,
      });
      const oneLeft = await waitForGroup((group) => group.instances.length === 1);
      const leftoverVolumes = await existingVolumes(volumesBefore);

      expect(grow.status).toBe(HTTP_NO_CONTENT);
      expect(shrink.status).toBe(HTTP_NO_CONTENT);
      expect(volumesBefore).toHaveLength(2);
      expect(oneLeft.desiredCapacity).toBe(1);
      // The remaining instance keeps its root volume; the scaled-in one lost it
      expect(leftoverVolumes).toEqual(
        await rootVolumesOf([oneLeft.instances[0]?.instanceId ?? '']),
      );
    },
    SCALING_TIMEOUT_MS,
  );

  it(
    'should delete the group, terminate its instances and delete their root volumes',
    async () => {
      const group = await getGroup();
      const volumeIds = await rootVolumesOf(group.instances.map((item) => item.instanceId));

      const response = await send(`/${encodeURIComponent(groupName)}`, 'DELETE');
      const after = await send(`/${encodeURIComponent(groupName)}`, 'GET');

      expect(response.status).toBe(HTTP_NO_CONTENT);
      expect(after.status).toBe(HTTP_NOT_FOUND);
      expect(volumeIds).toHaveLength(1);
      expect(await existingVolumes(volumeIds)).toEqual([]);
    },
    SCALING_TIMEOUT_MS,
  );
});
