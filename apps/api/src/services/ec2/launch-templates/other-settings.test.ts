import type { ResponseLaunchTemplateData } from '@aws-sdk/client-ec2';
import { describe, expect, it } from 'vitest';
import { toListedAddresses, toOtherInterfaceSettings, toOtherSettings } from './other-settings.js';

describe('toOtherSettings', () => {
  it('should name every setting without a field in the forms', () => {
    // Arrange
    const data: ResponseLaunchTemplateData = {
      ImageId: 'ami-0a',
      KernelId: 'aki-0a',
      SecurityGroups: ['web', 'ssh'],
      LicenseSpecifications: [{ LicenseConfigurationArn: 'arn:aws:license-manager:x' }],
      InstanceRequirements: { VCpuCount: { Min: 2 } },
      IamInstanceProfile: { Name: 'web' },
      Placement: {
        AvailabilityZone: 'us-east-1a',
        AvailabilityZoneId: 'use1-az1',
        GroupName: 'racks',
        PartitionNumber: 2,
      },
      InstanceMarketOptions: {
        MarketType: 'spot',
        SpotOptions: { MaxPrice: '0.05', BlockDurationMinutes: 60 },
      },
      CapacityReservationSpecification: {
        CapacityReservationPreference: 'capacity-reservations-only',
      },
      BlockDeviceMappings: [
        { DeviceName: '/dev/xvda', Ebs: { VolumeSize: 8, VolumeInitializationRate: 100 } },
        { DeviceName: '/dev/sdb', VirtualName: 'ephemeral0' },
        { DeviceName: '/dev/sdc', NoDevice: '' },
      ],
      TagSpecifications: [
        { ResourceType: 'instance', Tags: [{ Key: 'Name', Value: 'web' }] },
        { ResourceType: 'spot-instances-request', Tags: [{ Key: 'team', Value: 'ops' }] },
      ],
    };

    // Act
    const settings = toOtherSettings(data);

    // Assert
    expect(settings.map(({ name, of, value }) => [name, of, value])).toEqual([
      ['KernelId', null, 'aki-0a'],
      ['SecurityGroups', null, '["web","ssh"]'],
      ['LicenseSpecifications', null, 'arn:aws:license-manager:x'],
      ['InstanceRequirements', null, '{"VCpuCount":{"Min":2}}'],
      ['IamInstanceProfile.Name', null, 'web'],
      ['Placement.PartitionNumber', null, '2'],
      ['InstanceMarketOptions.SpotOptions.BlockDurationMinutes', null, '60'],
      [
        'CapacityReservationSpecification.CapacityReservationPreference',
        null,
        'capacity-reservations-only',
      ],
      ['VolumeInitializationRate', '/dev/xvda', '100'],
      ['VirtualName', '/dev/sdb', 'ephemeral0'],
      ['NoDevice', '/dev/sdc', 'true'],
      ['Tags', 'spot-instances-request', 'team=ops'],
    ]);
  });

  it('should name nothing for settings that the forms show', () => {
    expect(
      toOtherSettings({
        ImageId: 'ami-0a',
        CapacityReservationSpecification: { CapacityReservationPreference: 'open' },
        Placement: { AvailabilityZone: 'us-east-1a', Tenancy: 'default', GroupName: '' },
        LicenseSpecifications: [],
        // The defaults that an instance reports
        BlockDeviceMappings: [{ DeviceName: '/dev/xvda', Ebs: { VolumeSize: 8, EbsCardIndex: 0 } }],
      }),
    ).toEqual([]);
  });

  it('should tell the listed addresses of an interface from its other settings', () => {
    // Arrange
    const item = {
      DeviceIndex: 0,
      NetworkCardIndex: 0,
      SubnetId: 'subnet-0a',
      PrivateIpAddresses: [
        { Primary: true, PrivateIpAddress: '172.31.0.9' },
        { Primary: false, PrivateIpAddress: '172.31.0.10' },
      ],
      Ipv6Prefixes: [{ Ipv6Prefix: '2001:db8:0:0:1::/80' }],
      Ipv4PrefixCount: 1,
    };

    // Act
    const addresses = toListedAddresses(item);
    const others = toOtherInterfaceSettings(item);

    // Assert
    expect(addresses).toEqual(['172.31.0.9', '172.31.0.10', '2001:db8:0:0:1::/80']);
    expect(others).toEqual([{ name: 'Ipv4PrefixCount', of: null, value: '1' }]);
  });
});
