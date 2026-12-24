import {
  AutoScalingClient,
  CreateAutoScalingGroupCommand,
  DeleteAutoScalingGroupCommand,
  DescribeAutoScalingGroupsCommand,
  PutScalingPolicyCommand,
} from '@aws-sdk/client-auto-scaling';
import {
  CloudWatchClient,
  DeleteAlarmsCommand,
  DescribeAlarmsCommand,
  PutMetricAlarmCommand,
  PutMetricDataCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  CreateLaunchTemplateCommand,
  CreateLaunchTemplateVersionCommand,
  DeleteLaunchTemplateCommand,
  DeleteVolumeCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DescribeSubnetsCommand,
  DescribeVolumesCommand,
  EC2Client,
  RunInstancesCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import { CreateTopicCommand, DeleteTopicCommand, SNSClient } from '@aws-sdk/client-sns';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-service.js';
import type { NotificationInput } from './group-settings-service.js';
import type { InstanceRefreshSummary } from './instance-refresh-service.js';
import type { LifecycleHookSummary, WarmPoolSummary } from './lifecycle-service.js';
import type { PolicyForecast } from './predictive-scaling.js';
import type { ScalingPolicySummary } from './scaling-policies-service.js';
import type { ScheduledActionSummary } from './scheduled-actions-service.js';

const NAME_PREFIX = 'lc-ec2s-asg';
// t3.micro is offered in us-east-1a and us-east-1b only, so the group stays in those zones
const INSTANCE_TYPE = 't3.micro';
const ZONES = ['us-east-1a', 'us-east-1b'];
const WAIT = { timeout: 20_000, interval: 250 };
/** A refresh replaces one instance after the other. */
const REFRESH_WAIT = { timeout: 60_000, interval: 500 };
const TEST_TIMEOUT_MS = 90_000;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

const app = liveApp();
const config = loadConfig();
const factory = new ClientFactory(config, new EmulatorConnection(config));
const getEc2 = factory.provider('asg-features-ec2', (base) => new EC2Client(base));
const getAutoScaling = factory.provider('asg-features', (base) => new AutoScalingClient(base));
const getCloudWatch = factory.provider('asg-features-cw', (base) => new CloudWatchClient(base));
const getSns = factory.provider('asg-features-sns', (base) => new SNSClient(base));

const groupName = uniqueName(NAME_PREFIX);
const alarmName = uniqueName(NAME_PREFIX);
const mathAlarmName = `${alarmName}-math`;
const seenInstanceIds = new Set<string>();
let imageId = '';
let launchTemplateId = '';
let subnetIds: string[] = [];
let topicArn = '';

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/ec2/auto-scaling-groups/${groupName}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** The status, or the error body when the call failed, so a failure tells why. */
async function statusOf(path: string, method: string, body?: unknown): Promise<unknown> {
  const response = await send(path, method, body);
  return response.ok ? response.status : await response.json();
}

async function read<Body>(path: string): Promise<Body> {
  const response = await send(path);
  expect(response.status).toBe(200);
  return (await response.json()) as Body;
}

async function getGroup(): Promise<AutoScalingGroupSummary> {
  const { autoScalingGroup } = await read<{ autoScalingGroup: AutoScalingGroupSummary }>('');
  autoScalingGroup.instances.forEach((instance) => seenInstanceIds.add(instance.instanceId));
  return autoScalingGroup;
}

async function waitForInService(count: number): Promise<AutoScalingGroupSummary> {
  return vi.waitFor(async () => {
    const group = await getGroup();
    expect(
      group.instances.filter((instance) => instance.lifecycleState === 'InService'),
    ).toHaveLength(count);
    return group;
  }, WAIT);
}

async function alarmActions(name = alarmName): Promise<string[] | undefined> {
  const response = await getCloudWatch().send(new DescribeAlarmsCommand({ AlarmNames: [name] }));
  return response.MetricAlarms?.[0]?.AlarmActions;
}

async function removeLeftovers(): Promise<void> {
  if (seenInstanceIds.size === 0) return;
  const instanceIds = [...seenInstanceIds];
  const filter = [{ Name: 'instance-id', Values: instanceIds }];
  const found = await getEc2().send(new DescribeInstancesCommand({ Filters: filter }));
  const instances = (found.Reservations ?? []).flatMap((item) => item.Instances ?? []);
  const existing = instances.flatMap((item) => (item.InstanceId ? [item.InstanceId] : []));
  const volumeIds = instances
    .flatMap((item) => item.BlockDeviceMappings ?? [])
    .flatMap((mapping) => (mapping.Ebs?.VolumeId ? [mapping.Ebs.VolumeId] : []));
  if (existing.length > 0) {
    await getEc2().send(new TerminateInstancesCommand({ InstanceIds: existing }));
  }
  for (const volumeId of volumeIds) {
    await vi
      .waitFor(async () => {
        const { Volumes } = await getEc2().send(
          new DescribeVolumesCommand({ Filters: [{ Name: 'volume-id', Values: [volumeId] }] }),
        );
        if ((Volumes ?? []).length === 0) return;
        await getEc2().send(new DeleteVolumeCommand({ VolumeId: volumeId }));
      }, WAIT)
      .catch(() => undefined);
  }
}

describeLive('EC2 Auto Scaling group features against the emulator', () => {
  beforeAll(async () => {
    const [subnets, images, topic] = await Promise.all([
      getEc2().send(
        new DescribeSubnetsCommand({
          Filters: [
            { Name: 'default-for-az', Values: ['true'] },
            { Name: 'availability-zone', Values: ZONES },
          ],
        }),
      ),
      getEc2().send(
        new DescribeImagesCommand({
          Owners: ['amazon'],
          Filters: [
            { Name: 'name', Values: ['al2023-ami-2023*'] },
            { Name: 'architecture', Values: ['x86_64'] },
          ],
        }),
      ),
      getSns().send(new CreateTopicCommand({ Name: uniqueName(NAME_PREFIX) })),
    ]);
    subnetIds = (subnets.Subnets ?? []).flatMap((item) => (item.SubnetId ? [item.SubnetId] : []));
    imageId = images.Images?.[0]?.ImageId ?? '';
    topicArn = topic.TopicArn ?? '';
    const template = await getEc2().send(
      new CreateLaunchTemplateCommand({
        LaunchTemplateName: uniqueName(NAME_PREFIX),
        LaunchTemplateData: { ImageId: imageId, InstanceType: INSTANCE_TYPE },
      }),
    );
    launchTemplateId = template.LaunchTemplate?.LaunchTemplateId ?? '';
    await getEc2().send(
      new CreateLaunchTemplateVersionCommand({
        LaunchTemplateId: launchTemplateId,
        SourceVersion: '1',
        LaunchTemplateData: { InstanceType: INSTANCE_TYPE },
      }),
    );
    await getAutoScaling().send(
      new CreateAutoScalingGroupCommand({
        AutoScalingGroupName: groupName,
        LaunchTemplate: { LaunchTemplateId: launchTemplateId, Version: '1' },
        MinSize: 0,
        MaxSize: 4,
        DesiredCapacity: 0,
        VPCZoneIdentifier: subnetIds.join(','),
      }),
    );
    await getCloudWatch().send(
      new PutMetricAlarmCommand({
        AlarmName: alarmName,
        Namespace: NAME_PREFIX,
        MetricName: 'Load',
        Statistic: 'Average',
        Period: 60,
        EvaluationPeriods: 1,
        Threshold: 80,
        ComparisonOperator: 'GreaterThanThreshold',
        TreatMissingData: 'ignore',
      }),
    );
    const metric = { Namespace: NAME_PREFIX, MetricName: 'Load' };
    await getCloudWatch().send(
      new PutMetricAlarmCommand({
        AlarmName: mathAlarmName,
        Metrics: [
          { Id: 'e1', Expression: 'm1 * 2', ReturnData: true },
          {
            Id: 'm1',
            MetricStat: { Metric: metric, Period: 60, Stat: 'Average' },
            ReturnData: false,
          },
        ],
        EvaluationPeriods: 1,
        Threshold: 80,
        ComparisonOperator: 'GreaterThanThreshold',
        TreatMissingData: 'ignore',
      }),
    );
  });

  afterAll(async () => {
    const groups = await getAutoScaling().send(
      new DescribeAutoScalingGroupsCommand({ AutoScalingGroupNames: [groupName] }),
    );
    if ((groups.AutoScalingGroups ?? []).length > 0) {
      await getGroup();
      await getAutoScaling().send(
        new DeleteAutoScalingGroupCommand({ AutoScalingGroupName: groupName, ForceDelete: true }),
      );
    }
    await removeLeftovers();
    await getEc2().send(new DeleteLaunchTemplateCommand({ LaunchTemplateId: launchTemplateId }));
    await getCloudWatch().send(new DeleteAlarmsCommand({ AlarmNames: [alarmName, mathAlarmName] }));
    await getSns().send(new DeleteTopicCommand({ TopicArn: topicArn }));
  }, TEST_TIMEOUT_MS);

  it('should change the settings, the tags and the suspended processes', async () => {
    const statuses = [
      await statusOf('/settings', 'PUT', {
        defaultInstanceWarmup: 30,
        maxInstanceLifetime: 86_400,
        terminationPolicies: ['OldestInstance', 'Default'],
        capacityRebalance: true,
        deletionProtection: 'prevent-force-deletion',
      }),
      await statusOf('/tags', 'PUT', {
        tags: [{ key: 'team', value: 'web', propagateAtLaunch: true }],
      }),
      await statusOf('/suspended-processes', 'PATCH', {
        suspended: ['AZRebalance', 'HealthCheck'],
      }),
    ];
    const changed = await getGroup();
    statuses.push(
      await statusOf('/settings', 'PUT', {
        defaultInstanceWarmup: null,
        maxInstanceLifetime: null,
        deletionProtection: 'none',
      }),
      await statusOf('/tags', 'PUT', { tags: [] }),
      await statusOf('/suspended-processes', 'PATCH', {
        resumed: ['AZRebalance', 'HealthCheck'],
      }),
    );
    const restored = await getGroup();

    expect(statuses).toEqual([204, 204, 204, 204, 204, 204]);
    expect(changed).toMatchObject({
      defaultInstanceWarmup: 30,
      maxInstanceLifetime: 86_400,
      terminationPolicies: ['OldestInstance', 'Default'],
      capacityRebalance: true,
      deletionProtection: 'prevent-force-deletion',
      tags: [{ key: 'team', value: 'web', propagateAtLaunch: true }],
    });
    expect([...changed.suspendedProcesses].sort()).toEqual(['AZRebalance', 'HealthCheck']);
    expect(restored).toMatchObject({
      defaultInstanceWarmup: null,
      maxInstanceLifetime: null,
      deletionProtection: 'none',
      tags: [],
      suspendedProcesses: [],
    });
  });

  it('should keep a maintenance policy through other changes until it is removed', async () => {
    const policy = { minHealthyPercentage: 90, maxHealthyPercentage: 120 };
    const change = (next: typeof policy | null, loaded: typeof policy | null) =>
      statusOf('/settings', 'PUT', { instanceMaintenancePolicy: { policy: next, loaded } });

    const created = await change(policy, null);
    await statusOf('', 'PATCH', { maxSize: 3 });
    await statusOf('/settings', 'PUT', { defaultCooldown: 200 });
    const kept = await getGroup();
    const outdated = await change({ ...policy, minHealthyPercentage: 80 }, null);
    const removed = await change(null, policy);
    const after = await getGroup();
    await statusOf('', 'PATCH', { maxSize: 4 });

    expect([created, removed]).toEqual([204, 204]);
    expect(kept).toMatchObject({
      instanceMaintenancePolicy: policy,
      maxSize: 3,
      defaultCooldown: 200,
    });
    expect(outdated).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
    expect(after.instanceMaintenancePolicy).toBeNull();
  });

  it('should send notifications to a topic and refuse a missing one', async () => {
    const types = ['autoscaling:EC2_INSTANCE_LAUNCH', 'autoscaling:EC2_INSTANCE_TERMINATE'];
    const created = await statusOf('/notifications', 'POST', {
      topicArn,
      types: types.slice(0, 1),
    });
    const taken = await send('/notifications', 'POST', { topicArn, types });
    const changed = await statusOf('/notifications', 'PATCH', {
      topicArn,
      addedTypes: types.slice(1),
    });
    const missing = await send('/notifications', 'POST', { topicArn: `${topicArn}-none`, types });
    const { notifications } = await read<{ notifications: NotificationInput[] }>('/notifications');
    const deleted = await statusOf(
      `/notifications?topicArn=${encodeURIComponent(topicArn)}`,
      'DELETE',
    );
    const after = await read<{ notifications: NotificationInput[] }>('/notifications');

    expect([created, taken.status, changed, missing.status, deleted]).toEqual([
      201, 409, 204, 404, 204,
    ]);
    expect(notifications).toEqual([{ topicArn, types: expect.arrayContaining(types) }]);
    expect(after.notifications).toEqual([]);
  });

  it('should schedule an action, clear one of its sizes and delete it', async () => {
    const startTime = new Date(Date.now() + DAY_MS).toISOString();
    const recurring = {
      name: 'morning',
      minSize: 0,
      desiredCapacity: 1,
      recurrence: '0 8 * * 1-5',
      timeZone: 'Europe/Athens',
      startTime,
    };
    const created = await statusOf('/scheduled-actions', 'POST', recurring);
    const taken = await send('/scheduled-actions', 'POST', recurring);
    const first = await read<{ scheduledActions: ScheduledActionSummary[] }>('/scheduled-actions');
    const updated = await statusOf('/scheduled-actions/morning', 'PATCH', {
      minSize: null,
      desiredCapacity: 2,
    });
    const second = await read<{ scheduledActions: ScheduledActionSummary[] }>('/scheduled-actions');
    const deleted = await statusOf('/scheduled-actions/morning', 'DELETE');

    expect([created, taken.status, updated, deleted]).toEqual([201, 409, 204, 204]);
    expect(first.scheduledActions[0]).toMatchObject({
      name: 'morning',
      minSize: 0,
      desiredCapacity: 1,
      recurrence: '0 8 * * 1-5',
      timeZone: 'Europe/Athens',
    });
    expect(second.scheduledActions[0]).toMatchObject({
      minSize: null,
      desiredCapacity: 2,
      recurrence: '0 8 * * 1-5',
    });
  });

  it(
    'should link a policy to its alarm, run it by hand and take it off the alarm',
    async () => {
      const policy = {
        policyType: 'StepScaling',
        policyName: 'busy',
        alarmName,
        adjustmentType: 'ChangeInCapacity',
        metricAggregationType: 'Average',
        steps: [
          { lowerBound: 0, upperBound: 10, adjustment: 1 },
          { lowerBound: 10, adjustment: 2 },
        ],
      };
      const created = await statusOf('/policies', 'POST', policy);
      const { policies } = await read<{ policies: ScalingPolicySummary[] }>('/policies');
      const linked = await alarmActions();
      const disabled = await statusOf('/policies/busy/enabled', 'PUT', { enabled: false });
      const refused = await send('/policies/busy/execute', 'POST', {
        metricValue: 95,
        breachThreshold: 80,
      });
      const enabled = await statusOf('/policies/busy/enabled', 'PUT', { enabled: true });
      const executed = await statusOf('/policies/busy/execute', 'POST', {
        metricValue: 95,
        breachThreshold: 80,
      });
      const grown = await waitForInService(2);
      const deleted = await statusOf('/policies/busy', 'DELETE');

      expect([created, disabled, refused.status, enabled, executed, deleted]).toEqual([
        201, 204, 400, 204, 204, 204,
      ]);
      expect(policies[0]).toMatchObject({ policyName: 'busy', alarmNames: [alarmName] });
      expect(linked).toEqual([policies[0]?.policyArn]);
      expect(grown.desiredCapacity).toBe(2);
      expect(await alarmActions()).toEqual([]);
    },
    TEST_TIMEOUT_MS,
  );

  it('should change only the sent settings of a policy and move it between alarms', async () => {
    const policy = {
      policyType: 'SimpleScaling',
      policyName: 'calm',
      alarmName: mathAlarmName,
      adjustmentType: 'ChangeInCapacity',
      scalingAdjustment: 1,
    };
    const created = await statusOf('/policies', 'POST', policy);
    const resized = await statusOf('/policies/calm', 'PATCH', {
      policyType: 'SimpleScaling',
      scalingAdjustment: 2,
    });
    const linkedToMath = await alarmActions(mathAlarmName);
    const moved = await statusOf('/policies/calm', 'PATCH', {
      policyType: 'SimpleScaling',
      alarmName,
      replacedAlarmName: mathAlarmName,
    });
    const { policies } = await read<{ policies: ScalingPolicySummary[] }>('/policies');
    const unlinked = await alarmActions(mathAlarmName);
    const deleted = await statusOf('/policies/calm', 'DELETE');

    expect([created, resized, moved, deleted]).toEqual([201, 200, 200, 204]);
    expect(linkedToMath).toEqual([policies[0]?.policyArn]);
    expect(unlinked).toEqual([]);
    expect(policies[0]).toMatchObject({
      scalingAdjustment: 2,
      cooldown: null,
      alarmNames: [alarmName],
    });
  });

  it('should change a step scaling policy that has no alarm', async () => {
    await getAutoScaling().send(
      new PutScalingPolicyCommand({
        AutoScalingGroupName: groupName,
        PolicyName: 'silent',
        PolicyType: 'StepScaling',
        AdjustmentType: 'ChangeInCapacity',
        StepAdjustments: [{ MetricIntervalLowerBound: 0, ScalingAdjustment: 2 }],
      }),
    );
    const changed = await statusOf('/policies/silent', 'PATCH', {
      policyType: 'StepScaling',
      instanceWarmup: 60,
    });
    const { policies } = await read<{ policies: ScalingPolicySummary[] }>('/policies');
    const deleted = await statusOf('/policies/silent', 'DELETE');

    expect([changed, deleted]).toEqual([200, 204]);
    expect(policies.find(({ policyName }) => policyName === 'silent')).toMatchObject({
      steps: [{ lowerBound: 0, upperBound: null, adjustment: 2 }],
      estimatedInstanceWarmup: 60,
      alarmNames: [],
    });
  });

  it('should say in plain words that a time is too large to be read', async () => {
    const refused = await statusOf('/settings', 'PUT', { healthCheckGracePeriod: 99_999_999_999 });

    expect(refused).toEqual({
      error: { code: 'MalformedInput', message: expect.stringMatching(/enter a smaller one/) },
    });
  });

  it('should keep the settings of a predictive policy, which has no forecast at first', async () => {
    const policy = {
      policyType: 'PredictiveScaling',
      policyName: 'ahead',
      metricType: 'ASGCPUUtilization',
      targetValue: 40,
      scalesFromForecast: false,
      schedulingBufferSeconds: 300,
    };
    const created = await statusOf('/policies', 'POST', policy);
    const updated = await statusOf('/policies/ahead', 'PATCH', {
      policyType: policy.policyType,
      scalesFromForecast: true,
      maxCapacityBuffer: 10,
    });
    const { policies } = await read<{ policies: ScalingPolicySummary[] }>('/policies');
    const { forecast } = await read<{ forecast: PolicyForecast }>('/policies/ahead/forecast');
    const deleted = await statusOf('/policies/ahead', 'DELETE');

    expect([created, updated, deleted]).toEqual([201, 200, 204]);
    expect(policies.find(({ policyName }) => policyName === 'ahead')?.predictive).toEqual({
      metricType: 'ASGCPUUtilization',
      resourceLabel: null,
      targetValue: 40,
      scalesFromForecast: true,
      schedulingBufferSeconds: 300,
      maxCapacityBuffer: 10,
    });
    expect(forecast).toMatchObject({ load: [], capacity: [] });
  });

  it('should forecast from the metric data of the last day', async () => {
    // The namespaces of AWS take no data from outside, so the policy names a metric of its own
    const metric = {
      Namespace: NAME_PREFIX,
      MetricName: 'Requests',
      Dimensions: [{ Name: 'AutoScalingGroupName', Value: groupName }],
    };
    const queries = (stat: string) => ({
      MetricDataQueries: [{ Id: 'm1', MetricStat: { Metric: metric, Stat: stat } }],
    });
    await getCloudWatch().send(
      new PutMetricDataCommand({
        Namespace: metric.Namespace,
        MetricData: Array.from({ length: 30 }, (_, index) => ({
          MetricName: metric.MetricName,
          Dimensions: metric.Dimensions,
          Timestamp: new Date(Date.now() - (index + 1) * HOUR_MS),
          Value: 80,
        })),
      }),
    );
    await getAutoScaling().send(
      new PutScalingPolicyCommand({
        AutoScalingGroupName: groupName,
        PolicyName: 'own-metric',
        PolicyType: 'PredictiveScaling',
        PredictiveScalingConfiguration: {
          MetricSpecifications: [
            {
              TargetValue: 40,
              CustomizedScalingMetricSpecification: queries('Average'),
              CustomizedLoadMetricSpecification: queries('Sum'),
            },
          ],
        },
      }),
    );
    const { policies } = await read<{ policies: ScalingPolicySummary[] }>('/policies');
    const { forecast } = await read<{ forecast: PolicyForecast }>('/policies/own-metric/forecast');
    const deleted = await statusOf('/policies/own-metric', 'DELETE');

    expect(deleted).toBe(204);
    expect(
      policies.find(({ policyName }) => policyName === 'own-metric')?.predictive,
    ).toMatchObject({ metricType: null, scalesFromForecast: false });
    expect(forecast.load).toHaveLength(48);
    expect(forecast.load[0]?.value).toBe(80);
    expect(forecast.capacity[0]?.value).toBe(2);
  });

  it(
    'should attach, protect, put in standby and detach an instance',
    async () => {
      const launched = await getEc2().send(
        new RunInstancesCommand({
          ImageId: imageId,
          InstanceType: INSTANCE_TYPE,
          SubnetId: subnetIds[0],
          MinCount: 1,
          MaxCount: 1,
        }),
      );
      const instanceId = launched.Instances?.[0]?.InstanceId ?? '';
      seenInstanceIds.add(instanceId);
      const instanceIds = [instanceId];
      const find = (group: AutoScalingGroupSummary) =>
        group.instances.find((instance) => instance.instanceId === instanceId);

      // Attaching needs a running instance
      await vi.waitFor(async () => {
        expect(await statusOf('/instances/attach', 'POST', { instanceIds })).toBe(204);
      }, WAIT);
      const attached = await waitForInService(3);
      const isProtected = await statusOf('/instances/scale-in-protection', 'PUT', {
        instanceIds,
        protected: true,
      });
      const standby = await statusOf('/instances/enter-standby', 'POST', {
        instanceIds,
        decrementDesiredCapacity: true,
      });
      const inStandby = await vi.waitFor(async () => {
        const group = await getGroup();
        expect(find(group)?.lifecycleState).toBe('Standby');
        return group;
      }, WAIT);
      const back = await statusOf('/instances/exit-standby', 'POST', { instanceIds });
      await waitForInService(3);
      const detached = await statusOf('/instances/detach', 'POST', {
        instanceIds,
        decrementDesiredCapacity: true,
      });
      const after = await waitForInService(2);

      expect([isProtected, standby, back, detached]).toEqual([204, 204, 204, 204]);
      expect(attached.desiredCapacity).toBe(3);
      expect(find(inStandby)?.protectedFromScaleIn).toBe(true);
      expect(inStandby.desiredCapacity).toBe(2);
      expect(find(after)).toBeUndefined();
      expect(after.desiredCapacity).toBe(2);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should keep the other instances when it detaches one in standby',
    async () => {
      const before = await waitForInService(2);
      const [standbyId = '', ...otherIds] = before.instances.map(({ instanceId }) => instanceId);
      seenInstanceIds.add(standbyId);
      await statusOf('/instances/enter-standby', 'POST', {
        instanceIds: [standbyId],
        decrementDesiredCapacity: true,
      });
      await vi.waitFor(async () => {
        const group = await getGroup();
        const standby = group.instances.find(({ instanceId }) => instanceId === standbyId);
        expect(standby?.lifecycleState).toBe('Standby');
      }, WAIT);

      const detached = await statusOf('/instances/detach', 'POST', {
        instanceIds: [standbyId],
        decrementDesiredCapacity: true,
      });
      const after = await waitForInService(1);

      expect(detached).toBe(204);
      expect(after.desiredCapacity).toBe(1);
      expect(after.instances.map(({ instanceId }) => instanceId)).toEqual(otherIds);

      // The tests below count on two instances
      expect(await statusOf('', 'PATCH', { desiredCapacity: 2 })).toBe(204);
      await waitForInService(2);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should replace the instances with the new launch template version',
    async () => {
      const before = (await getGroup()).instances.map((instance) => instance.instanceId);
      const started = await statusOf('/instance-refreshes', 'POST', {
        minHealthyPercentage: 50,
        maxHealthyPercentage: 100,
        instanceWarmup: 0,
        skipMatching: false,
        autoRollback: false,
        launchTemplate: { launchTemplateId, version: '2' },
      });
      const refresh = await vi.waitFor(async () => {
        const { instanceRefreshes } = await read<{ instanceRefreshes: InstanceRefreshSummary[] }>(
          '/instance-refreshes',
        );
        await getGroup();
        expect(instanceRefreshes[0]?.status).toBe('Successful');
        return instanceRefreshes[0];
      }, REFRESH_WAIT);
      const after = await getGroup();

      expect(started).toBe(201);
      expect(refresh).toMatchObject({
        percentageComplete: 100,
        minHealthyPercentage: 50,
        launchTemplateVersion: '2',
      });
      expect(after.launchTemplate?.version).toBe('2');
      expect(after.instances.some((instance) => before.includes(instance.instanceId))).toBe(false);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should keep a warm pool and a lifecycle hook until they are deleted',
    async () => {
      const hook = {
        name: 'prepare',
        transition: 'autoscaling:EC2_INSTANCE_TERMINATING',
        heartbeatTimeout: 60,
        defaultResult: 'CONTINUE',
      };
      const hookCreated = await statusOf('/lifecycle-hooks', 'POST', hook);
      const hookTaken = await send('/lifecycle-hooks', 'POST', hook);
      const hookChanged = await statusOf('/lifecycle-hooks/prepare', 'PATCH', {
        heartbeatTimeout: 90,
      });
      const { lifecycleHooks } = await read<{ lifecycleHooks: LifecycleHookSummary[] }>(
        '/lifecycle-hooks',
      );
      const hookDeleted = await statusOf('/lifecycle-hooks/prepare', 'DELETE');

      const poolCreated = await statusOf('/warm-pool', 'POST', {
        minSize: 0,
        maxPreparedCapacity: 3,
        poolState: 'Stopped',
        reuseOnScaleIn: true,
      });
      const poolChanged = await statusOf('/warm-pool', 'PATCH', { minSize: 1 });
      const pool = await vi.waitFor(async () => {
        const { warmPool } = await read<{ warmPool: WarmPoolSummary | null }>('/warm-pool');
        warmPool?.instances.forEach((instance) => seenInstanceIds.add(instance.instanceId));
        expect(warmPool?.instances[0]?.lifecycleState).toBe('Warmed:Stopped');
        return warmPool;
      }, WAIT);
      const poolDeleted = await statusOf('/warm-pool', 'DELETE');
      await vi.waitFor(async () => {
        expect(await read('/warm-pool')).toEqual({ warmPool: null });
      }, WAIT);

      expect([hookCreated, hookTaken.status, hookChanged, hookDeleted]).toEqual([
        201, 409, 204, 204,
      ]);
      expect(lifecycleHooks).toEqual([
        expect.objectContaining({
          name: 'prepare',
          heartbeatTimeout: 90,
          defaultResult: 'CONTINUE',
        }),
      ]);
      expect([poolCreated, poolChanged, poolDeleted]).toEqual([201, 204, 204]);
      expect(pool).toMatchObject({ minSize: 1, maxPreparedCapacity: 3, reuseOnScaleIn: true });
    },
    TEST_TIMEOUT_MS,
  );

  it('should collect group metrics once they are on', async () => {
    const enabled = await statusOf('/group-metrics', 'PUT', { enabled: true });
    const { enabledMetrics } = await getGroup();
    const metrics = await vi.waitFor(async () => {
      const now = Date.now();
      const query = `startTime=${now - 3_600_000}&endTime=${now + 60_000}&period=60`;
      const answer = await read<{ metrics: Array<{ label: string; points: unknown[] }> }>(
        `/metrics?${query}`,
      );
      const desired = answer.metrics.find((metric) => metric.label === 'GroupDesiredCapacity');
      expect(desired?.points.length).toBeGreaterThan(0);
      return answer.metrics;
    }, WAIT);
    const disabled = await statusOf('/group-metrics', 'PUT', { enabled: false });

    expect([enabled, disabled]).toEqual([204, 204]);
    expect(enabledMetrics).toContain('GroupDesiredCapacity');
    expect(metrics).toHaveLength(8);
    expect((await getGroup()).enabledMetrics).toEqual([]);
  });
});
