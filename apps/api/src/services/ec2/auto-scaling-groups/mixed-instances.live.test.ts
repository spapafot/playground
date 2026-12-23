import {
  AutoScalingClient,
  CreateAutoScalingGroupCommand,
  DeleteAutoScalingGroupCommand,
  DescribeAutoScalingGroupsCommand,
  type MixedInstancesPolicy,
} from '@aws-sdk/client-auto-scaling';
import {
  CreateLaunchTemplateCommand,
  CreateLaunchTemplateVersionCommand,
  DeleteLaunchTemplateCommand,
  DescribeImagesCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-service.js';
import type { InstanceRefreshSummary } from './instance-refresh-service.js';

const WAIT = { timeout: 30_000, interval: 500 };
const TEST_TIMEOUT_MS = 45_000;

const app = liveApp();
const config = loadConfig();
const factory = new ClientFactory(config, new EmulatorConnection(config));
const getEc2 = factory.provider('mixed-ec2', (base) => new EC2Client(base));
const getAutoScaling = factory.provider('mixed-asg', (base) => new AutoScalingClient(base));

const groupName = uniqueName('lc-ec2s-mixed');
const templateIds: string[] = [];
let imageId = '';

async function createTemplate(name: string): Promise<string> {
  const { LaunchTemplate: template } = await getEc2().send(
    new CreateLaunchTemplateCommand({
      LaunchTemplateName: name,
      LaunchTemplateData: { ImageId: imageId, InstanceType: 't3.micro' },
    }),
  );
  const templateId = template?.LaunchTemplateId ?? '';
  templateIds.push(templateId);
  return templateId;
}

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/ec2/auto-scaling-groups/${groupName}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function storedGroup() {
  const response = await getAutoScaling().send(
    new DescribeAutoScalingGroupsCommand({ AutoScalingGroupNames: [groupName] }),
  );
  return response.AutoScalingGroups?.[0];
}

function withVersion(policy: MixedInstancesPolicy | undefined, version: string) {
  return {
    ...policy,
    LaunchTemplate: {
      ...policy?.LaunchTemplate,
      LaunchTemplateSpecification: {
        ...policy?.LaunchTemplate?.LaunchTemplateSpecification,
        Version: version,
      },
    },
  };
}

describeLive('EC2 Auto Scaling group with a mixed instances policy', () => {
  beforeAll(async () => {
    const images = await getEc2().send(new DescribeImagesCommand({ Owners: ['amazon'] }));
    imageId = images.Images?.[0]?.ImageId ?? '';
    const [templateId, otherId] = [
      await createTemplate(groupName),
      await createTemplate(`${groupName}-2`),
    ];
    await getEc2().send(
      new CreateLaunchTemplateVersionCommand({
        LaunchTemplateId: templateId,
        SourceVersion: '1',
        LaunchTemplateData: { InstanceType: 't3.small' },
      }),
    );
    await getAutoScaling().send(
      new CreateAutoScalingGroupCommand({
        AutoScalingGroupName: groupName,
        MinSize: 0,
        MaxSize: 1,
        DesiredCapacity: 0,
        AvailabilityZones: ['us-east-1a'],
        MixedInstancesPolicy: {
          LaunchTemplate: {
            LaunchTemplateSpecification: { LaunchTemplateId: templateId, Version: '1' },
            Overrides: [
              { InstanceType: 't3.small', WeightedCapacity: '2' },
              {
                InstanceType: 't3.micro',
                WeightedCapacity: '1',
                LaunchTemplateSpecification: { LaunchTemplateId: otherId, Version: '1' },
              },
            ],
          },
          InstancesDistribution: {
            OnDemandBaseCapacity: 1,
            OnDemandPercentageAboveBaseCapacity: 50,
            SpotAllocationStrategy: 'price-capacity-optimized',
          },
        },
      }),
    );
  });

  afterAll(async () => {
    await getAutoScaling().send(
      new DeleteAutoScalingGroupCommand({ AutoScalingGroupName: groupName, ForceDelete: true }),
    );
    for (const LaunchTemplateId of templateIds) {
      await getEc2().send(new DeleteLaunchTemplateCommand({ LaunchTemplateId }));
    }
  });

  it('should answer the template and the instance types of the policy', async () => {
    const response = await send('');
    const { autoScalingGroup } = (await response.json()) as {
      autoScalingGroup: AutoScalingGroupSummary;
    };

    expect(autoScalingGroup).toMatchObject({
      launchTemplate: { launchTemplateId: templateIds[0], version: '1' },
      mixedInstancesPolicy: {
        instanceTypes: ['t3.small', 't3.micro'],
        onDemandBaseCapacity: 1,
        onDemandPercentageAboveBaseCapacity: 50,
      },
    });
  });

  it('should keep the rest of the policy when its template changes', async () => {
    const before = await storedGroup();

    const response = await send('/settings', 'PUT', {
      launchTemplate: { launchTemplateId: templateIds[0], version: '2' },
    });

    const after = await storedGroup();
    expect(response.status).toBe(204);
    expect(after?.LaunchTemplate).toBeUndefined();
    expect(after?.MixedInstancesPolicy).toEqual(withVersion(before?.MixedInstancesPolicy, '2'));
  });

  it(
    'should keep the policy after an instance refresh with another version',
    async () => {
      const before = await storedGroup();

      const started = await send('/instance-refreshes', 'POST', {
        minHealthyPercentage: 90,
        maxHealthyPercentage: 100,
        skipMatching: false,
        autoRollback: false,
        launchTemplate: { launchTemplateId: templateIds[0], version: '1' },
      });

      expect(started.status).toBe(201);
      const refresh = await vi.waitFor(async () => {
        const response = await send('/instance-refreshes');
        const { instanceRefreshes } = (await response.json()) as {
          instanceRefreshes: InstanceRefreshSummary[];
        };
        expect(instanceRefreshes[0]?.status).toBe('Successful');
        return instanceRefreshes[0];
      }, WAIT);
      const after = await storedGroup();
      expect(refresh?.launchTemplateVersion).toBe('1');
      expect(after?.LaunchTemplate).toBeUndefined();
      expect(after?.MixedInstancesPolicy).toEqual(withVersion(before?.MixedInstancesPolicy, '1'));
    },
    TEST_TIMEOUT_MS,
  );
});
