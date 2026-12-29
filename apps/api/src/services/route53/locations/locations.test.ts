import {
  DescribeAvailabilityZonesCommand,
  DescribeRegionsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { expect, it } from 'vitest';
import { readLocations } from './locations.js';

it('should list Regions, Availability Zones and groups of Local Zones', async () => {
  // Arrange
  const ec2Mock = mockClient(EC2Client);
  ec2Mock.on(DescribeRegionsCommand).resolves({
    Regions: [{ RegionName: 'us-east-1' }, { RegionName: 'eu-west-1' }],
  });
  ec2Mock.on(DescribeAvailabilityZonesCommand).resolves({
    AvailabilityZones: [
      { ZoneType: 'availability-zone', ZoneId: 'use1-az1', GroupName: 'us-east-1-zg-1' },
      { ZoneType: 'local-zone', ZoneId: 'use1-bos1-az1', GroupName: 'us-east-1-bos-1' },
      { ZoneType: 'local-zone', ZoneId: 'use1-bos1-az2', GroupName: 'us-east-1-bos-1' },
      { ZoneType: 'wavelength-zone', ZoneId: 'use1-wl1', GroupName: 'us-east-1-wl1' },
    ],
  });

  // Act and assert
  await expect(readLocations(new EC2Client({}))).resolves.toEqual({
    regions: ['eu-west-1', 'us-east-1'],
    availabilityZones: [{ zoneId: 'use1-az1', groupName: 'us-east-1-zg-1' }],
    localZoneGroups: ['us-east-1-bos-1'],
  });
});
