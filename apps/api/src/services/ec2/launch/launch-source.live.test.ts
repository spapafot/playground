import {
  CancelCapacityReservationCommand,
  CreateCapacityReservationCommand,
  AssignIpv6AddressesCommand,
  CreateLaunchTemplateCommand,
  CreateSubnetCommand,
  CreateVpcCommand,
  DeleteLaunchTemplateCommand,
  DeleteSubnetCommand,
  DeleteVpcCommand,
  DescribeImagesCommand,
  DescribeInstanceAttributeCommand,
  DescribeInstancesCommand,
  DescribeLaunchTemplateVersionsCommand,
  DescribeSecurityGroupsCommand,
  DescribeSubnetsCommand,
  DescribeVolumesCommand,
  DescribeVpcsCommand,
  EC2Client,
  type Instance,
  type RequestLaunchTemplateData,
  ModifyInstanceAttributeCommand,
  RunInstancesCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { LaunchTemplateData } from '../launch-templates/launch-settings.js';
import type { LaunchTemplateVersionSummary } from '../launch-templates/launch-templates-service.js';
import type { LaunchResult } from './launch-service.js';

const NAME_PREFIX = 'lc-ec2-source';
const HTTP_CREATED = 201;
const HTTP_CONFLICT = 409;
const STATE_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 250;
const ROOT_DEVICE = '/dev/xvda';
/** A gzip header: user data that is not text. */
const BINARY_USER_DATA = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0xff, 0xfe]).toString('base64');

const app = liveApp();
const config = loadConfig();
const getClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-source-live',
  (base) => new EC2Client(base),
);
const templateIds: string[] = [];
const instanceIds: string[] = [];
let imageId = '';
let subnetId = '';
let groupId = '';

function send(path: string, body?: unknown) {
  return app.request(`/api/ec2${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function createTemplate(data: RequestLaunchTemplateData): Promise<string> {
  const response = await getClient().send(
    new CreateLaunchTemplateCommand({
      LaunchTemplateName: uniqueName(NAME_PREFIX),
      LaunchTemplateData: data,
    }),
  );
  const launchTemplateId = response.LaunchTemplate?.LaunchTemplateId ?? '';
  templateIds.push(launchTemplateId);
  return launchTemplateId;
}

async function readVersion(launchTemplateId: string, version: number) {
  const response = await getClient().send(
    new DescribeLaunchTemplateVersionsCommand({
      LaunchTemplateId: launchTemplateId,
      Versions: [String(version)],
    }),
  );
  return response.LaunchTemplateVersions?.[0]?.LaunchTemplateData;
}

/** What the page of "Launch more like this" loads. */
async function readInstance(instanceId: string): Promise<LaunchTemplateData> {
  const response = await send(`/launch/instance-data/${instanceId}`);
  return ((await response.json()) as { data: LaunchTemplateData }).data;
}

/** The volumes and the addresses show once the instance runs. */
async function waitForRunning(instanceId: string): Promise<Instance | undefined> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  for (;;) {
    const response = await getClient().send(
      new DescribeInstancesCommand({ InstanceIds: [instanceId] }),
    );
    const instance = response.Reservations?.[0]?.Instances?.[0];
    if (instance?.State?.Name === 'running' || Date.now() > deadline) return instance;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

/** The volumes of an instance, by device name. */
async function readVolumes(instance: Instance | undefined) {
  const { Volumes } = await getClient().send(
    new DescribeVolumesCommand({
      Filters: [{ Name: 'attachment.instance-id', Values: [instance?.InstanceId ?? ''] }],
    }),
  );
  return (Volumes ?? [])
    .map((volume) => [
      volume.Attachments?.[0]?.Device ?? '',
      volume.Size,
      volume.VolumeType,
      volume.Iops,
    ])
    .sort(([first], [second]) => String(first).localeCompare(String(second)));
}

async function launch(body: object): Promise<Instance | undefined> {
  const response = await send('/launch', body);
  const json = (await response.json()) as { launch: LaunchResult };
  expect(response.status, JSON.stringify(json)).toBe(HTTP_CREATED);
  instanceIds.push(...json.launch.instanceIds);
  return waitForRunning(json.launch.instanceIds[0] ?? '');
}

beforeAll(async () => {
  const client = getClient();
  const images = await client.send(
    new DescribeImagesCommand({
      Owners: ['amazon'],
      Filters: [
        { Name: 'name', Values: ['al2023-ami-2023*'] },
        { Name: 'architecture', Values: ['x86_64'] },
      ],
    }),
  );
  imageId = images.Images?.[0]?.ImageId ?? '';
  const subnets = await client.send(
    new DescribeSubnetsCommand({
      Filters: [
        { Name: 'default-for-az', Values: ['true'] },
        { Name: 'availability-zone', Values: ['us-east-1a'] },
      ],
    }),
  );
  subnetId = subnets.Subnets?.[0]?.SubnetId ?? '';
  const groups = await client.send(
    new DescribeSecurityGroupsCommand({
      Filters: [
        { Name: 'group-name', Values: ['default'] },
        { Name: 'vpc-id', Values: [subnets.Subnets?.[0]?.VpcId ?? ''] },
      ],
    }),
  );
  groupId = groups.SecurityGroups?.[0]?.GroupId ?? '';
});

afterAll(async () => {
  if (instanceIds.length > 0) await send('/instances/terminate', { instanceIds });
  for (const launchTemplateId of templateIds) {
    await getClient().send(new DeleteLaunchTemplateCommand({ LaunchTemplateId: launchTemplateId }));
  }
});

describeLive('EC2 launches and templates that start from a source', () => {
  it('should keep what the form lacks in a new version that also leaves a setting out', async () => {
    // Arrange
    const stored: RequestLaunchTemplateData = {
      ImageId: imageId,
      InstanceType: 't3.micro',
      KeyName: 'deploy',
      KernelId: 'aki-0123456789abcdef0',
      LicenseSpecifications: [
        {
          LicenseConfigurationArn:
            'arn:aws:license-manager:us-east-1:000000000000:license-configuration:lic-0a',
        },
      ],
      NetworkInterfaces: [
        {
          DeviceIndex: 0,
          SubnetId: subnetId,
          Groups: [groupId],
          Ipv6AddressCount: 1,
          ConnectionTrackingSpecification: { TcpEstablishedTimeout: 600 },
        },
      ],
      BlockDeviceMappings: [
        { DeviceName: '/dev/sdb', VirtualName: 'ephemeral0' },
        { DeviceName: ROOT_DEVICE, Ebs: { VolumeSize: 9, VolumeInitializationRate: 200 } },
      ],
      TagSpecifications: [
        { ResourceType: 'spot-instances-request', Tags: [{ Key: 'team', Value: 'ops' }] },
      ],
    };
    const launchTemplateId = await createTemplate(stored);
    const settings = {
      imageId,
      instanceType: 't3.micro',
      keyName: 'deploy',
      subnetId,
      securityGroupIds: [groupId],
      primaryInterface: { sourceIndex: 0 },
      rootVolume: { sourceIndex: 1, deviceName: ROOT_DEVICE, sizeGiB: 9 },
    };

    // Act
    const response = await send(`/launch-templates/${launchTemplateId}/versions`, {
      source: { launchTemplateId, version: '1', settings },
      data: {
        ...settings,
        keyName: undefined,
        rootVolume: { ...settings.rootVolume, sizeGiB: 12 },
        primaryInterface: { sourceIndex: 0, description: 'web' },
      },
    });

    // Assert
    expect(response.status).toBe(HTTP_CREATED);
    const { launchTemplateVersion } = (await response.json()) as {
      launchTemplateVersion: LaunchTemplateVersionSummary;
    };
    const { KeyName: storedKey, ...kept } = stored;
    expect(storedKey).toBe('deploy');
    expect(await readVersion(launchTemplateId, launchTemplateVersion.versionNumber)).toEqual({
      ...kept,
      NetworkInterfaces: [{ ...stored.NetworkInterfaces?.[0], Description: 'web' }],
      BlockDeviceMappings: [
        stored.BlockDeviceMappings?.[0],
        { DeviceName: ROOT_DEVICE, Ebs: { VolumeSize: 12, VolumeInitializationRate: 200 } },
      ],
    });
  });

  it('should leave the listed addresses out of a version with another subnet', async () => {
    // Arrange
    const { Subnets: subnets } = await getClient().send(
      new DescribeSubnetsCommand({
        Filters: [
          { Name: 'default-for-az', Values: ['true'] },
          { Name: 'availability-zone', Values: ['us-east-1b'] },
        ],
      }),
    );
    const otherSubnetId = subnets?.[0]?.SubnetId ?? '';
    const launchTemplateId = await createTemplate({
      ImageId: imageId,
      InstanceType: 't3.micro',
      NetworkInterfaces: [
        {
          DeviceIndex: 0,
          SubnetId: subnetId,
          PrivateIpAddresses: [{ Primary: true, PrivateIpAddress: '172.31.0.77' }],
          Ipv6Addresses: [{ Ipv6Address: '2001:db8::4' }],
          PrimaryIpv6: true,
        },
      ],
    });
    const settings = {
      imageId,
      instanceType: 't3.micro',
      subnetId,
      primaryInterface: { sourceIndex: 0 },
    };

    // Act
    const response = await send(`/launch-templates/${launchTemplateId}/versions`, {
      source: { launchTemplateId, version: '1', settings },
      data: { ...settings, subnetId: otherSubnetId },
    });

    // Assert
    expect(response.status).toBe(HTTP_CREATED);
    const { launchTemplateVersion } = (await response.json()) as {
      launchTemplateVersion: LaunchTemplateVersionSummary;
    };
    const stored = await readVersion(launchTemplateId, launchTemplateVersion.versionNumber);
    expect(stored?.NetworkInterfaces).toEqual([
      { DeviceIndex: 0, SubnetId: otherSubnetId, PrimaryIpv6: true },
    ]);
    expect(launchTemplateVersion.data.networkInterfaces).toMatchObject([
      { listedAddresses: [], otherSettings: [{ name: 'PrimaryIpv6', value: 'true' }] },
    ]);
  });

  it('should launch from a template without losing the addresses and volumes it sets', async () => {
    // Arrange
    const launchTemplateId = await createTemplate({
      ImageId: imageId,
      InstanceType: 't3.micro',
      NetworkInterfaces: [
        {
          DeviceIndex: 0,
          SubnetId: subnetId,
          Groups: [groupId],
          SecondaryPrivateIpAddressCount: 2,
        },
      ],
      BlockDeviceMappings: [
        { DeviceName: ROOT_DEVICE, Ebs: { VolumeSize: 9 } },
        { DeviceName: '/dev/sdf', Ebs: { VolumeSize: 3, DeleteOnTermination: true } },
      ],
    });
    const settings = {
      imageId,
      instanceType: 't3.micro',
      subnetId,
      securityGroupIds: [groupId],
      primaryInterface: { sourceIndex: 0, secondaryPrivateIpAddressCount: 2 },
      rootVolume: { sourceIndex: 0, deviceName: ROOT_DEVICE, sizeGiB: 9 },
      additionalVolumes: [{ sourceIndex: 1, deviceName: '/dev/sdf', sizeGiB: 3 }],
    };

    // Act
    const instance = await launch({
      count: 1,
      source: { launchTemplateId, version: '1', settings },
      settings: {
        ...settings,
        primaryInterface: { ...settings.primaryInterface, description: 'web' },
        rootVolume: { ...settings.rootVolume, sizeGiB: 10 },
      },
    });

    // Assert
    const primary = instance?.NetworkInterfaces?.[0];
    expect(primary?.Description).toBe('web');
    expect(primary?.PrivateIpAddresses).toHaveLength(3);
    expect(instance?.BlockDeviceMappings?.map((device) => device.DeviceName).sort()).toEqual([
      '/dev/sdf',
      ROOT_DEVICE,
    ]);
  });

  it('should launch like an instance that targets a Capacity Reservation', async () => {
    // Arrange
    const client = getClient();
    const { CapacityReservation: reservation } = await client.send(
      new CreateCapacityReservationCommand({
        InstanceType: 't3.micro',
        InstancePlatform: 'Linux/UNIX',
        AvailabilityZone: 'us-east-1a',
        InstanceCount: 2,
        InstanceMatchCriteria: 'targeted',
      }),
    );
    const capacityReservationId = reservation?.CapacityReservationId;
    const settings = {
      imageId,
      instanceType: 't3.micro',
      subnetId,
      capacityReservation: { capacityReservationId },
    };
    const original = await launch({ count: 1, settings });
    const instanceId = original?.InstanceId;

    try {
      // Act
      const source = { instanceId, settings, loaded: await readInstance(instanceId ?? '') };
      const copy = await launch({ count: 1, source, settings });

      // Assert
      expect(copy?.CapacityReservationId).toBe(capacityReservationId);
    } finally {
      await client.send(
        new CancelCapacityReservationCommand({ CapacityReservationId: capacityReservationId }),
      );
    }
  });

  it('should launch a template with hibernation once the root volume is encrypted', async () => {
    // Arrange
    const launchTemplateId = await createTemplate({
      ImageId: imageId,
      InstanceType: 't3.micro',
      HibernationOptions: { Configured: true },
    });
    const rootVolume = {
      deviceName: ROOT_DEVICE,
      sizeGiB: 8,
      volumeType: 'gp3',
      iops: 3000,
      throughput: 125,
      encrypted: false,
      deleteOnTermination: true,
    };
    const settings = { imageId, instanceType: 't3.micro', hibernation: true, rootVolume };

    // Act
    const instance = await launch({
      count: 1,
      source: { launchTemplateId, version: '1', settings },
      settings: { ...settings, rootVolume: { ...rootVolume, encrypted: true } },
    });

    // Assert
    expect(instance?.HibernationOptions?.Configured).toBe(true);
  });

  it('should launch the volumes that the form shows, without the removed one', async () => {
    // Arrange: EC2 makes a volume without a type gp2, and the root volume is the one of the AMI
    const launchTemplateId = await createTemplate({
      ImageId: imageId,
      InstanceType: 't3.micro',
      BlockDeviceMappings: [
        { DeviceName: '/dev/sdf', Ebs: { VolumeSize: 4 } },
        { DeviceName: '/dev/sdg', Ebs: { VolumeSize: 10, VolumeType: 'gp3' } },
        { DeviceName: '/dev/sdh', Ebs: { VolumeSize: 5 } },
      ],
    });
    const rootVolume = {
      deviceName: ROOT_DEVICE,
      sizeGiB: 8,
      volumeType: 'gp3',
      iops: 3000,
      throughput: 125,
      encrypted: false,
      deleteOnTermination: true,
    };
    const kept = { sourceIndex: 0, deviceName: '/dev/sdf', sizeGiB: 4, volumeType: 'gp2' };
    const changed = { ...rootVolume, sourceIndex: 1, deviceName: '/dev/sdg', sizeGiB: 10 };
    const removed = { ...kept, sourceIndex: 2, deviceName: '/dev/sdh', sizeGiB: 5 };
    const settings = { imageId, instanceType: 't3.micro', rootVolume };
    const source = {
      launchTemplateId,
      version: '1',
      settings: { ...settings, additionalVolumes: [kept, changed, removed] },
    };

    // Act
    const some = await launch({
      count: 1,
      source,
      settings: {
        ...settings,
        // An io1 volume takes at most 50 IOPS per GiB
        additionalVolumes: [
          kept,
          { ...changed, volumeType: 'io1', iops: 500, throughput: undefined },
        ],
      },
    });
    const none = await launch({ count: 1, source, settings });

    // Assert
    expect(await readVolumes(some)).toEqual([
      ['/dev/sdf', 4, 'gp2', 100],
      ['/dev/sdg', 10, 'io1', 500],
      [ROOT_DEVICE, 8, 'gp3', 3000],
    ]);
    expect(await readVolumes(none)).toEqual([[ROOT_DEVICE, 8, 'gp3', 3000]]);
  });

  it('should launch an instance like another one, with the settings that the form lacks', async () => {
    // Arrange
    const run = await getClient().send(
      new RunInstancesCommand({
        ImageId: imageId,
        InstanceType: 't3.micro',
        MinCount: 1,
        MaxCount: 1,
        NetworkInterfaces: [
          {
            DeviceIndex: 0,
            SubnetId: subnetId,
            Groups: [groupId],
            SecondaryPrivateIpAddressCount: 1,
            AssociatePublicIpAddress: true,
          },
        ],
        BlockDeviceMappings: [{ DeviceName: '/dev/sdf', Ebs: { VolumeSize: 2 } }],
        CreditSpecification: { CpuCredits: 'standard' },
        MaintenanceOptions: { AutoRecovery: 'disabled' },
        UserData: BINARY_USER_DATA,
      }),
    );
    const sourceId = run.Instances?.[0]?.InstanceId ?? '';
    instanceIds.push(sourceId);

    // Act
    const data = await readInstance(sourceId);
    const settings = {
      imageId: data.imageId,
      instanceType: data.instanceType,
      subnetId: data.subnetId,
      securityGroupIds: data.securityGroupIds,
      associatePublicIpAddress: data.associatePublicIpAddress,
      primaryInterface: { sourceIndex: 0 },
      userData: data.userData,
    };
    const instance = await launch({
      count: 1,
      source: { instanceId: sourceId, settings, loaded: data },
      settings: { ...settings, instanceType: 't3.small' },
    });

    // Assert
    expect(data.blockDevices).toEqual([]);
    expect(data.userData).toBe(BINARY_USER_DATA);
    expect(instance).toMatchObject({
      InstanceType: 't3.small',
      MaintenanceOptions: { AutoRecovery: 'disabled' },
    });
    expect(instance?.NetworkInterfaces?.[0]?.PrivateIpAddresses).toHaveLength(2);
    expect(instance?.PublicIpAddress).toBeTruthy();
    expect(instance?.BlockDeviceMappings?.map((device) => device.DeviceName)).toEqual([
      ROOT_DEVICE,
    ]);
    const userData = await getClient().send(
      new DescribeInstanceAttributeCommand({
        InstanceId: instance?.InstanceId,
        Attribute: 'userData',
      }),
    );
    expect(userData.UserData?.Value).toBe(BINARY_USER_DATA);
  });

  it('should refuse a copy of an instance that changed after the page loaded', async () => {
    // Arrange
    const settings = { imageId, instanceType: 't3.micro', subnetId };
    const original = await launch({ count: 1, settings });
    const instanceId = original?.InstanceId ?? '';
    const source = { instanceId, settings, loaded: await readInstance(instanceId) };
    await getClient().send(
      new ModifyInstanceAttributeCommand({
        InstanceId: instanceId,
        InstanceInitiatedShutdownBehavior: { Value: 'terminate' },
      }),
    );

    // Act
    const response = await send('/launch', { count: 1, source, settings });
    const reopened = { ...source, loaded: await readInstance(instanceId) };
    const copy = await launch({ count: 1, source: reopened, settings });

    // Assert
    expect(response.status).toBe(HTTP_CONFLICT);
    expect(copy?.InstanceId).toBeTruthy();
  });

  it('should launch like an instance that has IPv6 addresses and a prefix, without them', async () => {
    // Arrange
    const client = getClient();
    const created = await client.send(
      new CreateVpcCommand({ CidrBlock: '10.78.0.0/16', AmazonProvidedIpv6CidrBlock: true }),
    );
    const vpcId = created.Vpc?.VpcId ?? '';
    const vpcs = await client.send(new DescribeVpcsCommand({ VpcIds: [vpcId] }));
    const ipv6Block = vpcs.Vpcs?.[0]?.Ipv6CidrBlockAssociationSet?.[0]?.Ipv6CidrBlock ?? '';
    const subnet = await client.send(
      new CreateSubnetCommand({
        VpcId: vpcId,
        CidrBlock: '10.78.1.0/24',
        Ipv6CidrBlock: ipv6Block.replace('/56', '/64'),
      }),
    );
    const dualStackSubnetId = subnet.Subnet?.SubnetId ?? '';
    const run = await client.send(
      new RunInstancesCommand({
        ImageId: imageId,
        InstanceType: 't3.micro',
        MinCount: 1,
        MaxCount: 1,
        NetworkInterfaces: [{ DeviceIndex: 0, SubnetId: dualStackSubnetId }],
      }),
    );
    const sourceId = run.Instances?.[0]?.InstanceId ?? '';
    const source = await waitForRunning(sourceId);
    const networkInterfaceId = source?.NetworkInterfaces?.[0]?.NetworkInterfaceId;
    for (const request of [{ Ipv6AddressCount: 1 }, { Ipv6PrefixCount: 1 }]) {
      await client.send(
        new AssignIpv6AddressesCommand({ NetworkInterfaceId: networkInterfaceId, ...request }),
      );
    }
    const settings = {
      imageId,
      instanceType: 't3.micro',
      subnetId: dualStackSubnetId,
      primaryInterface: { sourceIndex: 0 },
    };

    // Act
    const response = await send('/launch', {
      count: 1,
      source: { instanceId: sourceId, settings, loaded: await readInstance(sourceId) },
      settings,
    });

    // Assert
    const json = (await response.json()) as { launch?: LaunchResult };
    const launchedIds = json.launch?.instanceIds ?? [];
    await send('/instances/terminate', { instanceIds: [sourceId, ...launchedIds] });
    await client.send(new DeleteSubnetCommand({ SubnetId: dualStackSubnetId }));
    await client.send(new DeleteVpcCommand({ VpcId: vpcId }));
    expect(response.status, JSON.stringify(json)).toBe(HTTP_CREATED);
  });
});
