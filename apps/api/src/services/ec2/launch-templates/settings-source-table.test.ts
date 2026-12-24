import {
  DescribeLaunchTemplateVersionsCommand,
  EC2Client,
  type LaunchTemplateTagSpecificationRequest,
  type RequestLaunchTemplateData,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { LaunchSettingsInput } from './launch-settings.js';
import { toLaunchFieldsFrom, toTemplateDataFrom } from './settings-source.js';

const ec2Mock = mockClient(EC2Client);
const client = new EC2Client({ region: 'us-east-1' });

/** What the form shows for the root volume of an AMI that the template does not mention. */
const IMAGE_ROOT = {
  deviceName: '/dev/xvda',
  sizeGiB: 8,
  volumeType: 'gp3',
  iops: 3000,
  throughput: 125,
  encrypted: false,
  deleteOnTermination: true,
} as const;
const GP3_VOLUME = {
  sourceIndex: 0,
  deviceName: '/dev/sdf',
  sizeGiB: 4,
  volumeType: 'gp3',
  iops: 3000,
  throughput: 125,
  encrypted: false,
  deleteOnTermination: true,
} as const;
/** A volume without a stored type: EC2 creates gp2, which has no IOPS or throughput to set. */
const GP2_VOLUME = {
  ...GP3_VOLUME,
  volumeType: 'gp2',
  iops: undefined,
  throughput: undefined,
} as const;
const GP3_STORED = { DeviceName: '/dev/sdf', Ebs: { VolumeSize: 4, VolumeType: 'gp3' } } as const;
const UNTYPED_STORED = { DeviceName: '/dev/sdf', Ebs: { VolumeSize: 4 } } as const;
const NAME_TAG: NonNullable<LaunchSettingsInput['tagSpecifications']>[number] = {
  resourceType: 'instance',
  tags: [{ key: 'Name', value: 'web' }],
};
const STORED_NAME_TAG: LaunchTemplateTagSpecificationRequest = {
  ResourceType: 'instance',
  Tags: [{ Key: 'Name', Value: 'web' }],
};

interface MergeCase {
  setting: string;
  stored: RequestLaunchTemplateData;
  /** What the form showed after it loaded the template. */
  shown: LaunchSettingsInput;
  /** What the form shows when the user saves. */
  wanted: LaunchSettingsInput;
  /** The settings of the new version. */
  version: RequestLaunchTemplateData;
  /** The settings of a launched instance, where they are not those of the version. */
  launched?: RequestLaunchTemplateData;
}

const CASES: MergeCase[] = [
  {
    setting: 'a stored volume that is kept',
    stored: { BlockDeviceMappings: [GP3_STORED] },
    shown: { additionalVolumes: [GP3_VOLUME] },
    wanted: { additionalVolumes: [GP3_VOLUME] },
    version: { BlockDeviceMappings: [GP3_STORED] },
  },
  {
    setting: 'a stored volume whose size changes',
    stored: { BlockDeviceMappings: [GP3_STORED] },
    shown: { additionalVolumes: [GP3_VOLUME] },
    wanted: { additionalVolumes: [{ ...GP3_VOLUME, sizeGiB: 9 }] },
    version: {
      BlockDeviceMappings: [{ DeviceName: '/dev/sdf', Ebs: { VolumeSize: 9, VolumeType: 'gp3' } }],
    },
  },
  {
    setting: 'a stored volume that becomes io1 with the shown IOPS',
    stored: { BlockDeviceMappings: [GP3_STORED] },
    shown: { additionalVolumes: [GP3_VOLUME] },
    wanted: { additionalVolumes: [{ ...GP3_VOLUME, volumeType: 'io1', throughput: undefined }] },
    version: {
      BlockDeviceMappings: [
        { DeviceName: '/dev/sdf', Ebs: { VolumeSize: 4, VolumeType: 'io1', Iops: 3000 } },
      ],
    },
  },
  {
    setting: 'a stored volume without a type that becomes gp3',
    stored: { BlockDeviceMappings: [UNTYPED_STORED] },
    shown: { additionalVolumes: [GP2_VOLUME] },
    wanted: { additionalVolumes: [GP3_VOLUME] },
    version: {
      BlockDeviceMappings: [
        {
          DeviceName: '/dev/sdf',
          Ebs: { VolumeSize: 4, VolumeType: 'gp3', Iops: 3000, Throughput: 125 },
        },
      ],
    },
  },
  {
    setting: 'a stored root volume without a type whose IOPS change',
    stored: { BlockDeviceMappings: [{ DeviceName: '/dev/xvda', Ebs: { VolumeSize: 8 } }] },
    shown: { rootVolume: { ...IMAGE_ROOT, sourceIndex: 0 } },
    wanted: { rootVolume: { ...IMAGE_ROOT, sourceIndex: 0, iops: 4000 } },
    version: {
      BlockDeviceMappings: [
        {
          DeviceName: '/dev/xvda',
          Ebs: { VolumeSize: 8, VolumeType: 'gp3', Iops: 4000, Throughput: 125 },
        },
      ],
    },
  },
  {
    setting: 'the only stored volume removed',
    stored: { BlockDeviceMappings: [GP3_STORED] },
    shown: { rootVolume: IMAGE_ROOT, additionalVolumes: [GP3_VOLUME] },
    wanted: { rootVolume: IMAGE_ROOT },
    version: {},
    launched: { BlockDeviceMappings: [{ DeviceName: '/dev/sdf', NoDevice: '' }] },
  },
  {
    setting: 'one of two stored volumes removed',
    stored: {
      BlockDeviceMappings: [GP3_STORED, { DeviceName: '/dev/sdg', Ebs: { VolumeSize: 5 } }],
    },
    shown: {
      additionalVolumes: [
        GP3_VOLUME,
        { ...GP2_VOLUME, sourceIndex: 1, deviceName: '/dev/sdg', sizeGiB: 5 },
      ],
    },
    wanted: { additionalVolumes: [GP3_VOLUME] },
    version: { BlockDeviceMappings: [GP3_STORED] },
    launched: {
      BlockDeviceMappings: [GP3_STORED, { DeviceName: '/dev/sdg', NoDevice: '' }],
    },
  },
  {
    setting: 'a stored volume on another device name',
    stored: { BlockDeviceMappings: [GP3_STORED] },
    shown: { additionalVolumes: [GP3_VOLUME] },
    wanted: { additionalVolumes: [{ ...GP3_VOLUME, deviceName: '/dev/sdh' }] },
    version: { BlockDeviceMappings: [{ ...GP3_STORED, DeviceName: '/dev/sdh' }] },
    launched: {
      BlockDeviceMappings: [
        { ...GP3_STORED, DeviceName: '/dev/sdh' },
        { DeviceName: '/dev/sdf', NoDevice: '' },
      ],
    },
  },
  {
    setting: 'the root volume of the AMI that is kept',
    stored: { ImageId: 'ami-0a' },
    shown: { imageId: 'ami-0a', rootVolume: IMAGE_ROOT },
    wanted: { imageId: 'ami-0a', rootVolume: IMAGE_ROOT },
    version: { ImageId: 'ami-0a' },
  },
  {
    setting: 'the root volume of the AMI with another size',
    stored: { ImageId: 'ami-0a' },
    shown: { imageId: 'ami-0a', rootVolume: IMAGE_ROOT },
    wanted: { imageId: 'ami-0a', rootVolume: { ...IMAGE_ROOT, sizeGiB: 20 } },
    version: {
      ImageId: 'ami-0a',
      BlockDeviceMappings: [
        {
          DeviceName: '/dev/xvda',
          Ebs: {
            VolumeSize: 20,
            VolumeType: 'gp3',
            Iops: 3000,
            Throughput: 125,
            Encrypted: false,
            DeleteOnTermination: true,
          },
        },
      ],
    },
  },
  {
    setting: 'a stored interface with another subnet',
    stored: { NetworkInterfaces: [{ DeviceIndex: 0, SubnetId: 'subnet-0a', Groups: ['sg-0a'] }] },
    shown: {
      subnetId: 'subnet-0a',
      securityGroupIds: ['sg-0a'],
      primaryInterface: { sourceIndex: 0 },
    },
    wanted: {
      subnetId: 'subnet-0b',
      securityGroupIds: ['sg-0a'],
      primaryInterface: { sourceIndex: 0 },
    },
    version: { NetworkInterfaces: [{ DeviceIndex: 0, SubnetId: 'subnet-0b', Groups: ['sg-0a'] }] },
  },
  {
    setting: 'an interface that the template does not have',
    stored: { KeyName: 'deploy' },
    shown: { keyName: 'deploy' },
    wanted: { keyName: 'deploy', primaryInterface: { description: 'web' } },
    version: {
      KeyName: 'deploy',
      NetworkInterfaces: [{ DeviceIndex: 0, Description: 'web', DeleteOnTermination: true }],
    },
  },
  {
    setting: 'the second interface removed',
    stored: { NetworkInterfaces: [{ DeviceIndex: 0 }, { DeviceIndex: 1, Description: 'second' }] },
    shown: {
      primaryInterface: { sourceIndex: 0 },
      additionalInterfaces: [{ sourceIndex: 1, description: 'second' }],
    },
    wanted: { primaryInterface: { sourceIndex: 0 } },
    version: { NetworkInterfaces: [{ DeviceIndex: 0 }] },
  },
  {
    setting: 'tags that are kept, next to a changed field',
    stored: { KeyName: 'deploy', TagSpecifications: [STORED_NAME_TAG] },
    shown: { keyName: 'deploy', tagSpecifications: [NAME_TAG] },
    wanted: { keyName: 'other', tagSpecifications: [NAME_TAG] },
    version: { KeyName: 'other', TagSpecifications: [STORED_NAME_TAG] },
  },
  {
    setting: 'the tags of one resource type removed',
    stored: {
      TagSpecifications: [
        STORED_NAME_TAG,
        { ResourceType: 'volume', Tags: [{ Key: 'Name', Value: 'web-vol' }] },
      ],
    },
    shown: {
      tagSpecifications: [
        NAME_TAG,
        { resourceType: 'volume', tags: [{ key: 'Name', value: 'web-vol' }] },
      ],
    },
    wanted: { tagSpecifications: [NAME_TAG] },
    version: { TagSpecifications: [STORED_NAME_TAG] },
  },
  {
    setting: 'changed user data',
    stored: { UserData: 'b25l' },
    shown: { userData: 'b25l' },
    wanted: { userData: 'dHdv' },
    version: { UserData: 'dHdv' },
  },
  {
    // The page names what a launch cannot take away (keptTemplateSettings)
    setting: 'user data removed, which a launch cannot do',
    stored: { UserData: 'b25l', KeyName: 'deploy' },
    shown: { userData: 'b25l', keyName: 'deploy' },
    wanted: { keyName: 'deploy' },
    version: { KeyName: 'deploy' },
    launched: { UserData: 'b25l', KeyName: 'deploy' },
  },
  {
    setting: 'hibernation of the template with the root volume encrypted for it',
    stored: { HibernationOptions: { Configured: true } },
    shown: { hibernation: true, rootVolume: IMAGE_ROOT },
    wanted: { hibernation: true, rootVolume: { ...IMAGE_ROOT, encrypted: true } },
    version: {
      HibernationOptions: { Configured: true },
      BlockDeviceMappings: [
        {
          DeviceName: '/dev/xvda',
          Ebs: {
            VolumeSize: 8,
            VolumeType: 'gp3',
            Iops: 3000,
            Throughput: 125,
            Encrypted: true,
            DeleteOnTermination: true,
          },
        },
      ],
    },
  },
  {
    setting: 'hibernation turned off',
    stored: { HibernationOptions: { Configured: true } },
    shown: { hibernation: true },
    wanted: { hibernation: false },
    version: { HibernationOptions: { Configured: false } },
  },
  {
    setting: 'a targeted reservation replaced by a preference',
    stored: {
      CapacityReservationSpecification: {
        CapacityReservationTarget: { CapacityReservationId: 'cr-0a' },
      },
    },
    shown: { capacityReservation: { capacityReservationId: 'cr-0a' } },
    wanted: { capacityReservation: { preference: 'none' } },
    version: { CapacityReservationSpecification: { CapacityReservationPreference: 'none' } },
  },
  {
    setting: 'a plain field that the template does not have',
    stored: { InstanceType: 't3.micro' },
    shown: { instanceType: 't3.micro' },
    wanted: { instanceType: 't3.micro', shutdownBehavior: 'terminate' },
    version: { InstanceType: 't3.micro', InstanceInitiatedShutdownBehavior: 'terminate' },
  },
];

/** JSON leaves out the undefined fields, as the SDK does. */
function asSent(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

describe('a form that starts from a launch template', () => {
  beforeEach(() => ec2Mock.reset());

  describe.each(CASES)('with $setting', ({ stored, shown, wanted, version, launched }) => {
    const source = { launchTemplateId: 'lt-0a', version: '1', settings: shown };

    beforeEach(() => {
      ec2Mock.on(DescribeLaunchTemplateVersionsCommand).resolves({
        LaunchTemplateVersions: [{ LaunchTemplateData: stored as object }],
      });
    });

    it('should store what the form shows in the new version', async () => {
      const data = await toTemplateDataFrom(client, source, wanted);

      expect(asSent(data)).toEqual(version);
    });

    it('should launch what the form shows', async () => {
      const overrides = await toLaunchFieldsFrom(client, source, wanted);

      // RunInstances takes the members of the template that the request leaves out
      expect(asSent({ ...stored, ...overrides })).toEqual(launched ?? version);
    });
  });
});
