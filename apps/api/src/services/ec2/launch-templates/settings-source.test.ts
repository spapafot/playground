import {
  DescribeLaunchTemplateVersionsCommand,
  EC2Client,
  GetLaunchTemplateDataCommand,
  type RequestLaunchTemplateData,
  type ResponseLaunchTemplateData,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { readInstanceLaunchData } from './instance-template-data.js';
import { type LaunchSettingsInput, toLaunchTemplateData } from './launch-settings.js';
import { mergeSettings, toLaunchFieldsFrom, toTemplateDataFrom } from './settings-source.js';

const TEMPLATE_ID = 'lt-0a';
const SUBNET_ID = 'subnet-0a';
const GROUP_ID = 'sg-0a';

const ec2Mock = mockClient(EC2Client);
const client = new EC2Client({ region: 'us-east-1' });

beforeEach(() => ec2Mock.reset());

function mockVersion(data: RequestLaunchTemplateData): void {
  ec2Mock.on(DescribeLaunchTemplateVersionsCommand).resolves({
    LaunchTemplateVersions: [{ LaunchTemplateId: TEMPLATE_ID, LaunchTemplateData: data as object }],
  });
}

/** The overrides of a launch from a template that holds `stored` and that the form showed. */
async function launchOverrides(
  stored: RequestLaunchTemplateData,
  loaded: LaunchSettingsInput,
  settings: LaunchSettingsInput,
) {
  mockVersion(stored);
  const source = { launchTemplateId: TEMPLATE_ID, version: '1', settings: loaded };
  return toLaunchFieldsFrom(client, source, settings);
}

/** What the page of "Launch more like this" loaded. */
async function loadedInstance() {
  const data = await readInstanceLaunchData(client, 'i-0a');
  return { ...toLaunchTemplateData(data as ResponseLaunchTemplateData) };
}

describe('mergeSettings', () => {
  it('should drop the listed addresses when the interface gets another subnet', () => {
    // Arrange
    const stored: RequestLaunchTemplateData = {
      NetworkInterfaces: [
        {
          DeviceIndex: 0,
          SubnetId: SUBNET_ID,
          PrivateIpAddresses: [{ Primary: true, PrivateIpAddress: '172.31.0.9' }],
          Ipv4Prefixes: [{ Ipv4Prefix: '172.31.0.16/28' }],
          Ipv6Addresses: [{ Ipv6Address: '2001:db8::4' }],
          Ipv6Prefixes: [{ Ipv6Prefix: '2001:db8:0:0:1::/80' }],
          PrimaryIpv6: true,
        },
      ],
    };
    const loaded: LaunchSettingsInput = {
      subnetId: SUBNET_ID,
      primaryInterface: { sourceIndex: 0 },
    };

    // Act
    const moved = mergeSettings(stored, loaded, { ...loaded, subnetId: 'subnet-0f' });
    const same = mergeSettings(stored, loaded, { ...loaded, instanceType: 't3.small' });

    // Assert
    expect(JSON.parse(JSON.stringify(moved.NetworkInterfaces))).toEqual([
      { DeviceIndex: 0, SubnetId: 'subnet-0f', PrimaryIpv6: true },
    ]);
    expect(same.NetworkInterfaces).toEqual(stored.NetworkInterfaces);
  });

  it('should put a new volume in the place of an emptied device', () => {
    // Arrange
    const stored: RequestLaunchTemplateData = {
      BlockDeviceMappings: [
        { DeviceName: '/dev/sdf', NoDevice: '' },
        { DeviceName: '/dev/sdg', NoDevice: '' },
      ],
    };
    const volume = { deviceName: '/dev/sdf', sizeGiB: 5, volumeType: 'gp3' as const };

    // Act
    const merged = mergeSettings(stored, {}, { additionalVolumes: [volume] });

    // Assert
    expect(merged.BlockDeviceMappings).toMatchObject([
      { DeviceName: '/dev/sdg', NoDevice: '' },
      { DeviceName: '/dev/sdf', Ebs: { VolumeSize: 5 } },
    ]);
  });

  it('should keep every setting that the form cannot show', () => {
    // Arrange
    const stored: RequestLaunchTemplateData = {
      InstanceType: 't3.micro',
      KeyName: 'deploy',
      KernelId: 'aki-0a',
      LicenseSpecifications: [{ LicenseConfigurationArn: 'arn:aws:license-manager:x' }],
      InstanceMarketOptions: {
        MarketType: 'spot',
        SpotOptions: { MaxPrice: '0.05', BlockDurationMinutes: 60 },
      },
      TagSpecifications: [
        { ResourceType: 'instance', Tags: [{ Key: 'Name', Value: 'web' }] },
        { ResourceType: 'spot-instances-request', Tags: [{ Key: 'team', Value: 'ops' }] },
      ],
    };
    const loaded: LaunchSettingsInput = {
      instanceType: 't3.micro',
      keyName: 'deploy',
      spot: { maxPrice: '0.05' },
      tagSpecifications: [{ resourceType: 'instance', tags: [{ key: 'Name', value: 'web' }] }],
    };

    // Act
    const merged = mergeSettings(stored, loaded, {
      instanceType: 't3.small',
      spot: { maxPrice: '0.07' },
    });

    // Assert
    expect(merged).toEqual({
      InstanceType: 't3.small',
      KernelId: 'aki-0a',
      LicenseSpecifications: stored.LicenseSpecifications,
      InstanceMarketOptions: {
        MarketType: 'spot',
        SpotOptions: { MaxPrice: '0.07', BlockDurationMinutes: 60 },
      },
      TagSpecifications: [
        { ResourceType: 'spot-instances-request', Tags: [{ Key: 'team', Value: 'ops' }] },
      ],
    });
  });

  it('should keep the hidden settings of the volumes, follow a renamed one and drop a removed one', () => {
    // Arrange
    const stored: RequestLaunchTemplateData = {
      BlockDeviceMappings: [
        { DeviceName: '/dev/sdx', VirtualName: 'ephemeral0' },
        { DeviceName: '/dev/xvda', Ebs: { VolumeSize: 9, VolumeInitializationRate: 200 } },
        { DeviceName: '/dev/sdb', Ebs: { VolumeSize: 1 } },
        { DeviceName: '/dev/sdc', Ebs: { VolumeSize: 2, EbsCardIndex: 1 } },
      ],
    };
    const root = { sourceIndex: 1, deviceName: '/dev/xvda', sizeGiB: 9 };
    const second = { sourceIndex: 3, deviceName: '/dev/sdc', sizeGiB: 2 };
    const loaded = {
      rootVolume: root,
      additionalVolumes: [{ sourceIndex: 2, deviceName: '/dev/sdb', sizeGiB: 1 }, second],
    };

    // Act
    const merged = mergeSettings(stored, loaded, {
      rootVolume: { ...root, sizeGiB: 20 },
      additionalVolumes: [
        { ...second, deviceName: '/dev/sdf' },
        { deviceName: '/dev/sdg', sizeGiB: 3 },
      ],
    });

    // Assert
    expect(merged.BlockDeviceMappings).toEqual([
      { DeviceName: '/dev/sdx', VirtualName: 'ephemeral0' },
      { DeviceName: '/dev/xvda', Ebs: { VolumeSize: 20, VolumeInitializationRate: 200 } },
      { DeviceName: '/dev/sdf', Ebs: { VolumeSize: 2, EbsCardIndex: 1 } },
      { DeviceName: '/dev/sdg', Ebs: { VolumeSize: 3 } },
    ]);
  });

  it('should take the root snapshot away with the AMI it belongs to', () => {
    // Arrange
    const stored: RequestLaunchTemplateData = {
      ImageId: 'ami-0a',
      BlockDeviceMappings: [{ DeviceName: '/dev/xvda', Ebs: { SnapshotId: 'snap-0a' } }],
    };
    const rootVolume = { sourceIndex: 0, deviceName: '/dev/xvda' };

    // Act
    const sameAmi = mergeSettings(
      stored,
      { imageId: 'ami-0a', rootVolume },
      { imageId: 'ami-0a', rootVolume: { ...rootVolume, sizeGiB: 9 } },
    );
    const otherAmi = mergeSettings(
      stored,
      { imageId: 'ami-0a', rootVolume },
      { imageId: 'ami-0b', rootVolume },
    );

    // Assert
    expect(sameAmi.BlockDeviceMappings?.[0]?.Ebs?.SnapshotId).toBe('snap-0a');
    expect(otherAmi.BlockDeviceMappings?.[0]?.Ebs?.SnapshotId).toBeUndefined();
  });

  it('should keep the hidden settings of each interface and number an added one freely', () => {
    // Arrange
    const stored: RequestLaunchTemplateData = {
      NetworkInterfaces: [
        { DeviceIndex: 0, SubnetId: SUBNET_ID, Groups: [GROUP_ID], Ipv6AddressCount: 1 },
        { DeviceIndex: 1, SubnetId: SUBNET_ID, Description: 'old' },
        { DeviceIndex: 3, SubnetId: SUBNET_ID, Description: 'data', Ipv4PrefixCount: 2 },
      ],
    };
    const data = { sourceIndex: 2, subnetId: SUBNET_ID, description: 'data' };
    const loaded = {
      subnetId: SUBNET_ID,
      securityGroupIds: [GROUP_ID],
      primaryInterface: { sourceIndex: 0 },
      additionalInterfaces: [{ sourceIndex: 1, subnetId: SUBNET_ID, description: 'old' }, data],
    };

    // Act
    const merged = mergeSettings(stored, loaded, {
      ...loaded,
      securityGroupIds: ['sg-0b'],
      additionalInterfaces: [data, { subnetId: SUBNET_ID, description: 'new' }],
    });

    // Assert
    expect(merged.NetworkInterfaces).toEqual([
      { DeviceIndex: 0, SubnetId: SUBNET_ID, Groups: ['sg-0b'], Ipv6AddressCount: 1 },
      { DeviceIndex: 1, SubnetId: SUBNET_ID, Description: 'data', Ipv4PrefixCount: 2 },
      { DeviceIndex: 2, SubnetId: SUBNET_ID, Description: 'new', DeleteOnTermination: true },
    ]);
  });

  it('should drop what belonged to a replaced choice', () => {
    // Arrange
    const stored: RequestLaunchTemplateData = {
      InstanceRequirements: { VCpuCount: { Min: 1 }, MemoryMiB: { Min: 512 } },
      IamInstanceProfile: { Name: 'web' },
      Placement: { GroupName: 'web', PartitionNumber: 2, Tenancy: 'default' },
      SecurityGroups: ['default'],
      CapacityReservationSpecification: {
        CapacityReservationTarget: { CapacityReservationResourceGroupArn: 'arn:aws:group' },
      },
    };

    // Act
    const merged = mergeSettings(
      stored,
      { placementGroupName: 'web', tenancy: 'default' },
      {
        instanceType: 't3.micro',
        iamInstanceProfileArn: 'arn:aws:iam::000000000000:instance-profile/api',
        placementGroupName: 'api',
        tenancy: 'default',
        securityGroupIds: [GROUP_ID],
        capacityReservation: { preference: 'none' },
      },
    );

    // Assert
    expect(merged).toEqual({
      InstanceType: 't3.micro',
      IamInstanceProfile: { Arn: 'arn:aws:iam::000000000000:instance-profile/api' },
      Placement: { GroupName: 'api', Tenancy: 'default' },
      SecurityGroupIds: [GROUP_ID],
      CapacityReservationSpecification: { CapacityReservationPreference: 'none' },
    });
  });

  it('should refuse a change that contradicts a setting the form cannot show', () => {
    // Arrange
    const interfaceWithList: RequestLaunchTemplateData = {
      NetworkInterfaces: [
        { DeviceIndex: 0, PrivateIpAddresses: [{ Primary: true, PrivateIpAddress: '10.0.0.4' }] },
      ],
    };
    const primaryInterface = { sourceIndex: 0 };

    // Act and assert
    expect(() =>
      mergeSettings(
        interfaceWithList,
        { primaryInterface },
        { primaryInterface: { ...primaryInterface, privateIpAddress: '10.0.0.9' } },
      ),
    ).toThrow(/lists the private IP addresses of this network interface one by one/);
    expect(() =>
      mergeSettings({ SecurityGroups: ['default'] }, {}, { subnetId: SUBNET_ID }),
    ).toThrow(/names its security groups instead of giving their IDs/);
  });
});

describe('toTemplateDataFrom', () => {
  it('should answer not found when the source version is gone', async () => {
    // Arrange
    ec2Mock.on(DescribeLaunchTemplateVersionsCommand).resolves({ LaunchTemplateVersions: [] });

    // Act and assert
    await expect(
      toTemplateDataFrom(client, { launchTemplateId: TEMPLATE_ID, version: '9', settings: {} }, {}),
    ).rejects.toMatchObject({ name: 'InvalidLaunchTemplateId.VersionNotFound' });
  });
});

describe('toLaunchFieldsFrom', () => {
  const xvda = { deviceName: '/dev/xvda', sizeGiB: 8 };

  it('should send only the settings that differ from the template', async () => {
    // Act
    const fields = await launchOverrides(
      { ImageId: 'ami-0a', InstanceType: 't3.micro', Monitoring: { Enabled: true } },
      { imageId: 'ami-0a', instanceType: 't3.micro', monitoring: true, rootVolume: xvda },
      { imageId: 'ami-0a', instanceType: 't3.small', keyName: 'deploy', rootVolume: xvda },
    );

    // Assert
    expect(fields).toEqual({ InstanceType: 't3.small', KeyName: 'deploy' });
  });

  it('should send nothing for a template that is launched without a change', async () => {
    // Act
    const fields = await launchOverrides(
      {
        ImageId: 'ami-0a',
        NetworkInterfaces: [{ DeviceIndex: 0, AssociatePublicIpAddress: true }],
      },
      {},
      {},
    );

    // Assert
    expect(fields).toEqual({});
  });

  it('should send every volume when one changes, because the request replaces the list', async () => {
    // Arrange
    const stored = {
      BlockDeviceMappings: [
        { DeviceName: '/dev/xvda', Ebs: { VolumeSize: 8 } },
        { DeviceName: '/dev/sdf', Ebs: { VolumeSize: 5 } },
      ],
    };
    const rootVolume = { ...xvda, sourceIndex: 0 };
    const sdf = { sourceIndex: 1, deviceName: '/dev/sdf', sizeGiB: 5 };
    const loaded = { rootVolume, additionalVolumes: [sdf] };

    // Act
    const resized = await launchOverrides(stored, loaded, {
      rootVolume,
      additionalVolumes: [{ ...sdf, sizeGiB: 9 }],
    });
    const removed = await launchOverrides(stored, loaded, { rootVolume });

    // Assert
    expect(resized).toEqual({
      BlockDeviceMappings: [
        { DeviceName: '/dev/xvda', Ebs: { VolumeSize: 8 } },
        { DeviceName: '/dev/sdf', Ebs: { VolumeSize: 9 } },
      ],
    });
    expect(removed).toEqual({
      BlockDeviceMappings: [
        { DeviceName: '/dev/xvda', Ebs: { VolumeSize: 8 } },
        { DeviceName: '/dev/sdf', NoDevice: '' },
      ],
    });
  });

  it('should send the whole interface of the template with the changed setting', async () => {
    // Arrange
    const stored = {
      NetworkInterfaces: [
        {
          DeviceIndex: 0,
          SubnetId: SUBNET_ID,
          Groups: [GROUP_ID],
          SecondaryPrivateIpAddressCount: 2,
        },
      ],
    };
    const loaded = {
      subnetId: SUBNET_ID,
      securityGroupIds: [GROUP_ID],
      primaryInterface: { sourceIndex: 0, secondaryPrivateIpAddressCount: 2 },
    };

    // Act
    const unchanged = await launchOverrides(stored, loaded, loaded);
    const changed = await launchOverrides(stored, loaded, {
      ...loaded,
      securityGroupIds: ['sg-0b'],
    });
    const dropped = await launchOverrides(stored, loaded, { subnetId: SUBNET_ID });

    // Assert
    expect(unchanged).toEqual({});
    expect(changed).toEqual({
      NetworkInterfaces: [
        {
          DeviceIndex: 0,
          SubnetId: SUBNET_ID,
          Groups: ['sg-0b'],
          SecondaryPrivateIpAddressCount: 2,
        },
      ],
    });
    expect(dropped).toEqual({
      NetworkInterfaces: [{ DeviceIndex: 0, SubnetId: SUBNET_ID, DeleteOnTermination: true }],
    });
  });

  it('should send only the changed groups when the template has no interface', async () => {
    // Act
    const fields = await launchOverrides(
      { SecurityGroupIds: [GROUP_ID] },
      { securityGroupIds: [GROUP_ID] },
      { securityGroupIds: ['sg-0b'] },
    );

    // Assert
    expect(fields).toEqual({ SecurityGroupIds: ['sg-0b'] });
  });

  it('should send the whole placement of the template when a part of it changes', async () => {
    // Arrange
    const stored = {
      Placement: { AvailabilityZone: 'us-east-1b', GroupName: 'web', PartitionNumber: 2 },
    };
    const loaded = { availabilityZone: 'us-east-1b', placementGroupName: 'web' };

    // Act
    const fields = await launchOverrides(stored, loaded, { ...loaded, tenancy: 'dedicated' });

    // Assert
    expect(fields).toEqual({ Placement: { ...stored.Placement, Tenancy: 'dedicated' } });
  });

  it('should launch with every setting of an instance except its volumes and other interfaces', async () => {
    // Arrange
    ec2Mock.on(GetLaunchTemplateDataCommand).resolves({
      LaunchTemplateData: {
        ImageId: 'ami-0a',
        RamDiskId: 'ari-0a',
        LicenseSpecifications: [{ LicenseConfigurationArn: 'arn:aws:license-manager:x' }],
        MetadataOptions: { State: 'applied', HttpTokens: 'required' },
        Placement: {
          AvailabilityZone: 'us-east-1a',
          AvailabilityZoneId: 'use1-az1',
          GroupName: '',
        },
        BlockDeviceMappings: [{ DeviceName: '/dev/xvda', Ebs: { SnapshotId: 'snap-0a' } }],
        NetworkInterfaces: [
          { DeviceIndex: 1, NetworkInterfaceId: 'eni-0b', SubnetId: SUBNET_ID },
          {
            DeviceIndex: 0,
            NetworkInterfaceId: 'eni-0a',
            SubnetId: SUBNET_ID,
            Groups: [GROUP_ID],
            AssociatePublicIpAddress: true,
            Ipv6Addresses: [{ Ipv6Address: '2001:db8::4' }],
            Ipv6Prefixes: [{ Ipv6Prefix: '2001:db8:0:0:1::/80' }],
            Ipv4Prefixes: [{ Ipv4Prefix: '172.31.0.16/28' }],
            NetworkCardIndex: 0,
          },
        ],
      },
    });
    const loaded: LaunchSettingsInput = {
      imageId: 'ami-0a',
      subnetId: SUBNET_ID,
      securityGroupIds: [GROUP_ID],
      associatePublicIpAddress: true,
      primaryInterface: { sourceIndex: 0 },
      metadataOptions: { httpTokens: 'required' },
      rootVolume: xvda,
    };

    // Act
    const fields = await toLaunchFieldsFrom(
      client,
      {
        instanceId: 'i-0a',
        settings: loaded,
        loaded: await loadedInstance(),
      },
      { ...loaded, instanceType: 't3.small' },
    );

    // Assert
    expect(JSON.parse(JSON.stringify(fields))).toEqual({
      ImageId: 'ami-0a',
      InstanceType: 't3.small',
      RamdiskId: 'ari-0a',
      LicenseSpecifications: [{ LicenseConfigurationArn: 'arn:aws:license-manager:x' }],
      MetadataOptions: { HttpTokens: 'required' },
      Placement: {},
      NetworkInterfaces: [
        {
          DeviceIndex: 0,
          SubnetId: SUBNET_ID,
          Groups: [GROUP_ID],
          AssociatePublicIpAddress: true,
          NetworkCardIndex: 0,
        },
      ],
    });
  });

  it('should refuse the copy of an instance that changed after the page loaded', async () => {
    // Arrange
    ec2Mock
      .on(GetLaunchTemplateDataCommand)
      .resolvesOnce({ LaunchTemplateData: { KeyName: 'deploy' } })
      .resolves({ LaunchTemplateData: { KeyName: 'deploy', KernelId: 'aki-0a' } });
    const settings: LaunchSettingsInput = { keyName: 'deploy' };
    const source = { instanceId: 'i-0a', settings, loaded: await loadedInstance() };

    // Act
    const copies = [
      toLaunchFieldsFrom(client, source, settings),
      toTemplateDataFrom(client, source, settings),
    ];

    // Assert
    for (const copy of copies) await expect(copy).rejects.toThrow('The instance i-0a changed');
  });
});
