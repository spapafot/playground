import { describe, expect, it } from 'vitest';

import {
  backupWindowError,
  counterpartPlan,
  defaultSnapshotName,
  formatDatabasePlan,
  formatEngine,
  maintenanceWindowError,
  masterUsernameError,
  nextDatabaseName,
  passwordError,
  resourceNameError,
  sortedPlans,
} from './databases-format';
import { testDatabaseBundles } from './databases-test-data';

describe('databases-format', () => {
  describe('formatEngine', () => {
    it('should name the engine with its version', () => {
      expect(formatEngine('mysql', '8.4.11')).toBe('MySQL 8.4.11');
      expect(formatEngine('postgres', '18.6')).toBe('PostgreSQL 18.6');
      expect(formatEngine(null, null)).toBe('-');
    });
  });

  describe('formatDatabasePlan', () => {
    it('should write the plan like the console cards', () => {
      expect(formatDatabasePlan({ ramSizeInGb: 1, cpuCount: 2, diskSizeInGb: 40 })).toBe(
        '1 GB RAM, 2 vCPUs, 40 GB SSD',
      );
    });

    it('should answer "-" while the hardware is unknown', () => {
      expect(formatDatabasePlan({ ramSizeInGb: null, cpuCount: 2, diskSizeInGb: 40 })).toBe('-');
    });
  });

  describe('nextDatabaseName', () => {
    it('should skip the numbers other databases use, ignoring case', () => {
      expect(nextDatabaseName([])).toBe('Database-1');
      expect(nextDatabaseName(['database-1', 'Database-2', 'other'])).toBe('Database-3');
    });
  });

  describe('defaultSnapshotName', () => {
    it('should append the time in milliseconds', () => {
      expect(defaultSnapshotName('Database-1', new Date('2026-11-21T00:00:00.000Z'))).toBe(
        'Database-1-1795219200000',
      );
    });
  });

  describe('resourceNameError', () => {
    it.each(['a', '-db', 'db-', 'my.db'])('should refuse %s', (name) => {
      expect(resourceNameError(name, 'database')).not.toBeNull();
    });

    it('should accept letters, digits, underscores and hyphens', () => {
      expect(resourceNameError('Database_1-a', 'database')).toBeNull();
    });
  });

  describe('masterUsernameError', () => {
    it('should allow 16 characters on MySQL and 63 on PostgreSQL', () => {
      expect(masterUsernameError('a'.repeat(17), 'mysql')).not.toBeNull();
      expect(masterUsernameError('a'.repeat(17), 'postgres')).toBeNull();
      expect(masterUsernameError('1user', 'postgres')).not.toBeNull();
    });
  });

  describe('passwordError', () => {
    it('should apply the engine limits and refuse /, " and @', () => {
      expect(passwordError('Abcdefg1', 'mysql')).toBeNull();
      expect(passwordError('Abcdef1', 'mysql')).not.toBeNull();
      expect(passwordError('a'.repeat(42), 'mysql')).not.toBeNull();
      expect(passwordError('a'.repeat(42), 'postgres')).toBeNull();
      expect(passwordError('abc/defgh', 'mysql')).not.toBeNull();
      expect(passwordError('abc defgh', 'mysql')).not.toBeNull();
      expect(passwordError('abc@defgh', 'mysql')).not.toBeNull();
    });
  });

  describe('backupWindowError', () => {
    it('should accept a 30 minute window, also across midnight', () => {
      expect(backupWindowError('03:00-03:30')).toBeNull();
      expect(backupWindowError('23:45-00:15')).toBeNull();
    });

    it('should refuse a shorter window and other formats', () => {
      expect(backupWindowError('03:00-03:10')).toBe('The window must be at least 30 minutes.');
      expect(backupWindowError('3:00-3:30')).not.toBeNull();
    });
  });

  describe('maintenanceWindowError', () => {
    it('should want a day on both ends', () => {
      expect(maintenanceWindowError('Tue:11:30-Tue:12:00')).toBeNull();
      expect(maintenanceWindowError('wed:04:00-wed:04:30')).toBeNull();
      expect(maintenanceWindowError('11:30-12:00')).not.toBeNull();
    });
  });

  describe('sortedPlans', () => {
    it('should keep one tab of plans and sort them by the field', () => {
      expect(sortedPlans(testDatabaseBundles, false, 'price').map((plan) => plan.bundleId)).toEqual(
        ['micro_2_0', 'small_2_0'],
      );
      expect(
        sortedPlans(testDatabaseBundles, true, 'storage').map((plan) => plan.bundleId),
      ).toEqual(['micro_ha_2_0', 'small_ha_2_0']);
    });
  });

  describe('counterpartPlan', () => {
    it('should switch between a plan and its High Availability version', () => {
      expect(counterpartPlan(testDatabaseBundles, 'small_2_0', true)).toBe('small_ha_2_0');
      expect(counterpartPlan(testDatabaseBundles, 'small_ha_2_0', false)).toBe('small_2_0');
    });

    it("should fall back to the tab's cheapest plan", () => {
      expect(counterpartPlan(testDatabaseBundles, '', true)).toBe('micro_ha_2_0');
    });
  });
});
