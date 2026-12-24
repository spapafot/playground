import { describe, expect, it } from 'vitest';

import type { LaunchTemplateBlockDevice } from '../launch-templates/launch-templates-types';
import { image, windowsImage } from '../volumes/ebs-test-data';
import {
  defaultRootVolume,
  fitRootVolume,
  newDataVolume,
  storageSummary,
  toDataVolumeInputs,
  validateDataVolumes,
  volumesFromTemplate,
} from './launch-volumes';

const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';

function blockDevice(overrides: Partial<LaunchTemplateBlockDevice>): LaunchTemplateBlockDevice {
  return {
    deviceName: '/dev/xvda',
    snapshotId: null,
    isEbs: true,
    volumeSizeGiB: null,
    volumeType: null,
    iops: null,
    throughput: null,
    encrypted: null,
    kmsKeyId: null,
    deleteOnTermination: null,
    ...overrides,
  };
}

describe('launch-volumes', () => {
  describe('fitRootVolume', () => {
    const bigger = {
      ...windowsImage(),
      blockDevices: [{ ...image().blockDevices[0]!, deviceName: '/dev/sda1', volumeSizeGiB: 30 }],
    };

    it('should move the volume to the new AMI root device and raise it to its size', () => {
      // Arrange
      const rootVolume = { ...defaultRootVolume(image()), size: '8' };

      // Act
      const fitted = fitRootVolume(rootVolume, bigger, image());
      const back = fitRootVolume(fitted, image(), bigger);

      // Assert
      expect(fitted).toMatchObject({ deviceName: '/dev/sda1', size: '30' });
      // Nobody chose the 30 GiB, so the size of the AMI comes back
      expect(back).toMatchObject({ deviceName: '/dev/xvda', size: '8' });
    });

    it('should keep a size that the user chose', () => {
      // Arrange
      const rootVolume = { ...defaultRootVolume(image()), size: '20' };

      // Act
      const fitted = fitRootVolume(rootVolume, { ...image(), imageId: 'ami-0b' }, image());

      // Assert
      expect(fitted?.size).toBe('20');
    });

    it('should drop a typed size below the next AMI, also for the one after it', () => {
      // Arrange
      const rootVolume = { ...defaultRootVolume(image()), size: '10', isSizeTyped: true };

      // Act
      const raised = fitRootVolume(rootVolume, bigger, image());
      const back = fitRootVolume(raised, image(), bigger);

      // Assert
      expect(raised?.size).toBe('30');
      expect(back?.size).toBe('8');
    });
  });

  describe('newDataVolume', () => {
    it('should take the first free device name', () => {
      // Act
      const volume = newDataVolume(['/dev/xvda', '/dev/sdf', '/dev/xvdg']);

      // Assert
      expect(volume).toMatchObject({ deviceName: '/dev/sdh', volumeType: 'gp3', size: '8' });
    });
  });

  describe('toDataVolumeInputs', () => {
    it('should send IOPS and a key only where they apply', () => {
      // Arrange
      const encrypted = { ...newDataVolume([]), encrypted: true, kmsKeyId: KEY_ARN };
      const magnetic = {
        ...newDataVolume(['/dev/sdf']),
        volumeType: 'st1' as const,
        size: '125',
        kmsKeyId: KEY_ARN,
      };

      // Act
      const inputs = toDataVolumeInputs([encrypted, magnetic]);

      // Assert
      expect(inputs).toEqual([
        {
          deviceName: '/dev/sdf',
          sizeGiB: 8,
          volumeType: 'gp3',
          iops: 3000,
          throughput: 125,
          encrypted: true,
          kmsKeyId: KEY_ARN,
          deleteOnTermination: true,
        },
        {
          deviceName: '/dev/sdg',
          sizeGiB: 125,
          volumeType: 'st1',
          encrypted: false,
          deleteOnTermination: true,
        },
      ]);
    });
  });

  describe('volumesFromTemplate', () => {
    it('should tell the root volume from the others by the root device of the AMI', () => {
      // Arrange
      const devices = [
        blockDevice({ deviceName: '/dev/sdf', snapshotId: 'snap-1', volumeType: 'st1' }),
        blockDevice({ deviceName: '/dev/xvda', volumeSizeGiB: 12, volumeType: 'io2', iops: 4000 }),
      ];

      // Act
      const volumes = volumesFromTemplate(devices, image());

      // Assert
      expect(volumes.rootVolume).toMatchObject({
        deviceName: '/dev/xvda',
        size: '12',
        volumeType: 'io2',
        iops: '4000',
      });
      expect(volumes.additionalVolumes).toMatchObject([
        { deviceName: '/dev/sdf', snapshotId: 'snap-1', volumeType: 'st1', size: '' },
      ]);
    });

    it('should show the type that EC2 uses when the template stores none', () => {
      // Arrange
      const devices = [
        blockDevice({ deviceName: '/dev/xvda', volumeSizeGiB: 12 }),
        blockDevice({ deviceName: '/dev/sdf', volumeSizeGiB: 5 }),
      ];
      const gp2Image = {
        ...image(),
        blockDevices: [{ ...image().blockDevices[0]!, volumeType: 'gp2' }],
      };

      // Act
      const volumes = volumesFromTemplate(devices, gp2Image);

      // Assert
      expect(volumes.rootVolume).toMatchObject({ volumeType: 'gp2', iops: '' });
      expect(volumes.additionalVolumes).toMatchObject([{ volumeType: 'gp2', iops: '' }]);
      expect(volumesFromTemplate(devices, image()).rootVolume?.volumeType).toBe('gp3');
    });

    it('should have no root volume when the template leaves it to the AMI', () => {
      // Act
      const volumes = volumesFromTemplate(
        [blockDevice({ deviceName: '/dev/sdf', volumeSizeGiB: 5 })],
        undefined,
      );

      // Assert
      expect(volumes.rootVolume).toBeNull();
      expect(volumes.additionalVolumes).toHaveLength(1);
    });
  });

  describe('validateDataVolumes', () => {
    it('should refuse a missing, malformed or repeated device name', () => {
      // Arrange
      const named = (deviceName: string) => ({ ...newDataVolume([]), deviceName });

      // Act
      const errors = validateDataVolumes(
        [named(''), named('sdb'), named('/dev/sdf'), named('/dev/xvdf'), named('/dev/xvda')],
        ['/dev/xvda'],
      );

      // Assert
      const taken = 'Another volume of this instance uses the device name.';
      expect(errors).toEqual([
        { deviceName: 'Enter a device name.' },
        { deviceName: 'Enter a device name such as /dev/sdf or xvdf.' },
        null,
        { deviceName: taken },
        { deviceName: taken },
      ]);
    });

    it('should accept an empty size only for a volume from a snapshot', () => {
      // Arrange
      const empty = { ...newDataVolume([]), size: '' };
      const fromSnapshot = { ...newDataVolume(['/dev/sdf']), size: '', snapshotId: 'snap-1' };

      // Act
      const errors = validateDataVolumes([empty, fromSnapshot], []);

      // Assert
      expect(errors).toEqual([{ size: 'Enter a size from 1 to 65536 GiB.' }, null]);
    });
  });

  describe('storageSummary', () => {
    it('should count every volume of the form', () => {
      // Act
      const summary = storageSummary(defaultRootVolume(image()), [
        { ...newDataVolume([]), size: '20' },
      ]);

      // Assert
      expect(summary).toBe('2 volume(s) - 28 GiB');
      expect(storageSummary(null)).toBe('-');
    });
  });
});
