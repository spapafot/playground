import { describe, expect, it } from 'vitest';

import { instanceClassSpecs } from './create-format';
import {
  generatePassword,
  parseBackupWindow,
  parseMaintenanceWindow,
  toBackupWindow,
  toMaintenanceWindow,
  validateIdentifier,
  validatePassword,
} from './create-rules';
import { initialCreateForm, minimumStorageThreshold } from './database-form';
import { diffInstance } from './modify-diff';

describe('create rules', () => {
  describe('validateIdentifier', () => {
    it('should accept letters, digits and single hyphens', () => {
      expect(validateIdentifier('database-1', 'instance')).toBeNull();
    });

    it('should refuse two consecutive hyphens, a trailing hyphen and a leading digit', () => {
      expect(validateIdentifier('a--b', 'instance')).not.toBeNull();
      expect(validateIdentifier('ab-', 'cluster')).not.toBeNull();
      expect(validateIdentifier('1ab', 'cluster')).not.toBeNull();
    });

    it('should name the kind when the identifier is missing', () => {
      expect(validateIdentifier(' ', 'cluster')).toBe('The DB cluster identifier is required.');
    });
  });

  describe('validatePassword', () => {
    it('should refuse the symbols the console refuses', () => {
      expect(validatePassword('LcCreate@Pass1', 'postgres')).toBe(
        "Can't contain / ' \" @ or spaces.",
      );
    });

    it('should cap MySQL passwords at 41 characters', () => {
      expect(validatePassword('a'.repeat(42), 'mysql')).toBe('Must be at most 41 characters.');
      expect(validatePassword('a'.repeat(42), 'postgres')).toBeNull();
    });

    it('should generate 16 letters and digits', () => {
      expect(generatePassword()).toMatch(/^[A-Za-z0-9]{16}$/);
    });
  });

  describe('windows', () => {
    it('should build a daily backup window', () => {
      expect(toBackupWindow({ choose: true, day: 'mon', start: '23:30', durationHours: 1 })).toBe(
        '23:30-00:30',
      );
    });

    it('should build a maintenance window that crosses into the next day', () => {
      expect(
        toMaintenanceWindow({ choose: true, day: 'sun', start: '23:45', durationHours: 0.5 }),
      ).toBe('sun:23:45-mon:00:15');
    });

    it('should read the windows RDS reports', () => {
      expect(parseBackupWindow('07:00-07:30')).toEqual({
        choose: true,
        day: 'mon',
        start: '07:00',
        durationHours: 0.5,
      });
      expect(parseMaintenanceWindow('sat:23:00-sun:01:00')).toMatchObject({
        day: 'sat',
        start: '23:00',
        durationHours: 2,
      });
    });

    it('should send nothing for No preference', () => {
      expect(
        toBackupWindow({ choose: false, day: 'mon', start: '07:00', durationHours: 1 }),
      ).toBeUndefined();
    });
  });

  it('should derive vCPUs and memory from the class name', () => {
    expect(instanceClassSpecs('db.m5d.large')).toEqual({ vcpus: 2, memoryGib: 8 });
    expect(instanceClassSpecs('db.r7g.xlarge')).toEqual({ vcpus: 4, memoryGib: 32 });
    expect(instanceClassSpecs('db.t4g.micro')).toEqual({ vcpus: 2, memoryGib: 1 });
    expect(instanceClassSpecs('db.serverless')).toBeNull();
  });

  it('should start the storage threshold 10% above the allocated storage', () => {
    expect(minimumStorageThreshold('20')).toBe(22);
    expect(minimumStorageThreshold('100')).toBe(110);
  });

  describe('diffInstance', () => {
    it('should send only what changed, and turn autoscaling off with the current size', () => {
      // The form shows the size that waits for the maintenance window
      const initial = {
        ...initialCreateForm('postgres'),
        allocatedStorage: '40',
        storageAutoscaling: true,
      };
      const form = {
        ...initial,
        deletionProtection: !initial.deletionProtection,
        storageAutoscaling: false,
      };

      const { request, rows } = diffInstance(initial, form, null, 20);

      expect(request).toEqual({
        deletionProtection: form.deletionProtection,
        maxAllocatedStorage: 20,
      });
      expect(rows.map((row) => row.attribute)).toEqual([
        'Deletion protection',
        'Maximum storage threshold',
      ]);
    });

    it('should turn autoscaling off with the new size when the same save changes it', () => {
      const initial = {
        ...initialCreateForm('postgres'),
        allocatedStorage: '20',
        storageAutoscaling: true,
      };
      const form = { ...initial, allocatedStorage: '60', storageAutoscaling: false };

      const { request } = diffInstance(initial, form, null, 20);

      expect(request).toEqual({ allocatedStorage: 60, maxAllocatedStorage: 60 });
    });
  });
});
