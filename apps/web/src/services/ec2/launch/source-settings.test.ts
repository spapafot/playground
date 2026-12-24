import { describe, expect, it } from 'vitest';

import { image } from '../volumes/ebs-test-data';
import { draftFromTemplateData, type LaunchDraft } from './launch-draft';
import { SUBNET_A, SUBNET_C, emptyTemplateData, emptyTemplateInterface } from './launch-test-data';
import { newDataVolume } from './launch-volumes';
import { leftOutAddresses, sourceSettingsOf } from './source-settings';

const setting = (name: string, of: string | null = null) => ({ name, of, value: 'x' });

const draft = draftFromTemplateData(
  emptyTemplateData({
    subnetId: SUBNET_A,
    placementGroupName: 'racks',
    networkInterfaces: [
      emptyTemplateInterface({
        subnetId: SUBNET_A,
        listedAddresses: ['172.31.0.9'],
        otherSettings: [setting('PrimaryIpv6')],
      }),
    ],
    otherSettings: [
      setting('KernelId'),
      setting('SecurityGroups'),
      setting('Placement.PartitionNumber'),
      setting('NoDevice', '/dev/sdf'),
    ],
  }),
  'template',
  image(),
);

function settingsOf(changed: LaunchDraft, isTemplateLaunch = false) {
  return sourceSettingsOf(changed, { primarySubnetId: changed.subnetId, isTemplateLaunch });
}

describe('sourceSettingsOf', () => {
  it('should name every setting of an unchanged source as kept', () => {
    expect(settingsOf(draft)).toEqual({
      kept: [
        'KernelId',
        'SecurityGroups',
        'Placement.PartitionNumber',
        'NoDevice of /dev/sdf',
        'PrimaryIpv6 of network interface 1',
        '172.31.0.9 of network interface 1',
      ],
      dropped: [],
    });
  });

  it('should name what the changes of the user leave out', () => {
    // Arrange
    const changed = {
      ...draft,
      subnetId: SUBNET_C,
      securityGroupIds: ['sg-0a'],
      placementGroupName: null,
      additionalVolumes: [{ ...newDataVolume([]), deviceName: '/dev/sdf' }],
    };

    // Act
    const settings = settingsOf(changed);

    // Assert
    expect(settings).toEqual({
      kept: ['KernelId', 'PrimaryIpv6 of network interface 1'],
      dropped: ['SecurityGroups', 'Placement.PartitionNumber', 'NoDevice of /dev/sdf'],
    });
  });

  it('should name what a launch cannot take out of its template as kept', () => {
    // Arrange
    const changed = { ...draft, securityGroupIds: ['sg-0a'], placementGroupName: null };

    // Act
    const { kept, dropped } = settingsOf(changed, true);

    // Assert
    expect(kept).toEqual(expect.arrayContaining(['SecurityGroups', 'Placement.PartitionNumber']));
    expect(dropped).toEqual([]);
  });

  it('should say nothing about a volume or an interface that the user removed', () => {
    // Arrange
    const withVolume = draftFromTemplateData(
      emptyTemplateData({
        blockDevices: [
          {
            deviceName: '/dev/sdg',
            snapshotId: null,
            volumeSizeGiB: 5,
            volumeType: 'gp3',
            iops: null,
            throughput: null,
            encrypted: null,
            kmsKeyId: null,
            deleteOnTermination: null,
            isEbs: true,
          },
        ],
        networkInterfaces: [emptyTemplateInterface({ otherSettings: [setting('PrimaryIpv6')] })],
        otherSettings: [setting('VolumeInitializationRate', '/dev/sdg')],
      }),
      'template',
      image(),
    );

    // Act
    const before = settingsOf(withVolume);
    const after = settingsOf({ ...withVolume, additionalVolumes: [], interfaces: [] });

    // Assert
    expect(before.kept).toEqual([
      'VolumeInitializationRate of /dev/sdg',
      'PrimaryIpv6 of network interface 1',
    ]);
    expect(after).toEqual({ kept: [], dropped: [] });
  });
});

describe('leftOutAddresses', () => {
  it('should name the listed addresses once the interface is in another subnet', () => {
    expect(leftOutAddresses(draft, SUBNET_A)).toEqual([]);
    expect(leftOutAddresses(draft, SUBNET_C)).toEqual(['172.31.0.9 of network interface 1']);
  });

  it('should name the listed addresses once an existing interface takes the place', () => {
    // Arrange
    const interfaces = draft.interfaces.map((item) => ({ ...item, networkInterfaceId: 'eni-0a' }));

    // Assert
    expect(leftOutAddresses({ ...draft, interfaces }, SUBNET_A)).toEqual([
      '172.31.0.9 of network interface 1',
    ]);
  });
});
