import { describe, expect, it } from 'vitest';

import { attachment } from './ebs-test-data';
import { canDetach, nextDeviceName } from './volume-format';
import {
  changeVolumeType,
  defaultVolumeSettingsDraft,
  gp2Iops,
  iopsConstraint,
  limitsOf,
  toVolumeSettings,
  validateVolumeSettings,
} from './volume-type-limits';

describe('volume type limits', () => {
  it('should start with the captured gp3 defaults', () => {
    expect(defaultVolumeSettingsDraft()).toEqual({
      volumeType: 'gp3',
      size: '100',
      iops: '3000',
      throughput: '125',
    });
    expect(iopsConstraint(limitsOf('gp3'))).toBe('Min: 3000 IOPS, Max: 80000 IOPS.');
  });

  it('should fit the size into the new type and reset its performance values', () => {
    const draft = changeVolumeType(defaultVolumeSettingsDraft(), 'st1');

    expect(draft).toEqual({ volumeType: 'st1', size: '125', iops: '', throughput: '' });
  });

  it('should refuse values outside the limits of the type', () => {
    const errors = validateVolumeSettings({
      volumeType: 'gp3',
      size: '0',
      iops: '90000',
      throughput: '100',
    });

    expect(errors).toEqual({
      size: 'Enter a size from 1 to 65536 GiB.',
      iops: 'Enter IOPS from 3000 to 80000.',
      throughput: 'Enter a throughput from 125 to 2000 MiB/s.',
    });
  });

  it('should refuse a size below the current size when modifying', () => {
    const errors = validateVolumeSettings(
      { volumeType: 'gp2', size: '10', iops: '', throughput: '' },
      { minSizeGiB: 20 },
    );

    expect(errors.size).toBe('The new size must be at least the current size of 20 GiB.');
  });

  it('should send IOPS and throughput only for the types that have them', () => {
    expect(
      toVolumeSettings({ volumeType: 'io2', size: '8', iops: '5000', throughput: '' }),
    ).toEqual({ volumeType: 'io2', sizeGiB: 8, iops: 5000, throughput: undefined });
    expect(gp2Iops(10)).toBe(100);
    expect(gp2Iops(100)).toBe(300);
  });
});

describe('volume attachments', () => {
  it('should suggest the first free data device', () => {
    expect(nextDeviceName(['/dev/xvda'])).toBe('/dev/sdf');
    expect(nextDeviceName(['/dev/xvda', '/dev/sdf', '/dev/xvdg'])).toBe('/dev/sdh');
  });

  it('should keep the root device of a running instance attached', () => {
    expect(canDetach(attachment({ isRootDevice: true, instanceState: 'running' }))).toBe(false);
    expect(canDetach(attachment({ isRootDevice: true, instanceState: 'terminated' }))).toBe(true);
    expect(canDetach(attachment({ isRootDevice: false, instanceState: 'running' }))).toBe(true);
  });
});
