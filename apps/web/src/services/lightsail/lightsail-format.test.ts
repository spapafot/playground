import { describe, expect, it } from 'vitest';

import {
  formatLocation,
  formatMemory,
  formatPlace,
  formatPrice,
  formatState,
  formatStorage,
  formatTag,
  formatTransfer,
  formatVcpus,
  greeting,
  matchesFilter,
  stateIndicatorType,
} from './lightsail-format';

describe('lightsail-format', () => {
  describe('greeting', () => {
    it.each([
      [9, 'Good morning'],
      [12, 'Good afternoon'],
      [17, 'Good afternoon'],
      [18, 'Good evening'],
    ])('should greet at %i:00 with "%s"', (hour, expected) => {
      expect(greeting(new Date(2026, 10, 21, hour, 0))).toBe(expected);
    });
  });

  describe('plan values', () => {
    it('should write prices as the console does', () => {
      expect(formatPrice(5)).toBe('$5');
      expect(formatPrice(1324)).toBe('$1,324');
      expect(formatPrice(9.5)).toBe('$9.50');
      expect(formatPrice(2.5)).toBe('$2.50');
    });

    it('should write memory in MB below 1 GB and in GB from 1 GB', () => {
      expect(formatMemory(0.5)).toBe('512 MB');
      expect(formatMemory(1)).toBe('1 GB');
      expect(formatMemory(16)).toBe('16 GB');
    });

    it('should write storage with thousands separators', () => {
      expect(formatStorage(1280)).toBe('1,280 GB');
    });

    it('should write transfer in TB from 1,024 GB', () => {
      expect(formatTransfer(100)).toBe('100 GB');
      expect(formatTransfer(2048)).toBe('2 TB');
    });

    it('should use the singular for one vCPU only', () => {
      expect(formatVcpus(1)).toBe('1 vCPU');
      expect(formatVcpus(2)).toBe('2 vCPUs');
      expect(formatVcpus(0.25)).toBe('0.25 vCPUs');
    });
  });

  describe('locations', () => {
    it('should name a zone the way the location block does', () => {
      expect(formatPlace('Virginia', 'us-east-1', 'us-east-1a')).toBe(
        'Virginia, Zone A (us-east-1a)',
      );
    });

    it('should name a Region-wide place with all zones', () => {
      expect(formatPlace('Virginia', 'us-east-1')).toBe('Virginia, all zones (us-east-1)');
    });

    it('should show the Region only for a resource in the zone "all"', () => {
      const location = { regionName: 'us-east-1', availabilityZone: 'all' };

      expect(formatLocation(location, 'Virginia')).toBe('Virginia (us-east-1)');
    });
  });

  describe('states', () => {
    it.each([
      ['running', 'Running', 'success'],
      ['in-use', 'In-use', 'success'],
      ['PENDING_VALIDATION', 'Pending validation', 'in-progress'],
      ['InProgress', 'In progress', 'in-progress'],
      ['DEPLOYING', 'Deploying', 'in-progress'],
      ['stopped', 'Stopped', 'stopped'],
      ['DISABLED', 'Disabled', 'stopped'],
      ['FAILED', 'Failed', 'error'],
    ])('should show %s as "%s" with the %s icon', (state, text, type) => {
      expect(formatState(state)).toBe(text);
      expect(stateIndicatorType(state)).toBe(type);
    });

    it('should show a missing state as "-"', () => {
      expect(formatState(null)).toBe('-');
    });
  });

  describe('tags and filter', () => {
    it('should write a key-only tag as its key', () => {
      expect(formatTag({ key: 'web', value: null })).toBe('web');
      expect(formatTag({ key: 'env', value: 'prod' })).toBe('env: prod');
    });

    it('should match the filter text case-insensitively in any field', () => {
      expect(matchesFilter('VIRG', ['lc-ls-web', 'Virginia'])).toBe(true);
      expect(matchesFilter('db', ['lc-ls-web', null])).toBe(false);
      expect(matchesFilter('  ', ['anything'])).toBe(true);
    });
  });
});
