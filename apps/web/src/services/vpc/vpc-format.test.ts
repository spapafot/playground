import { describe, expect, it } from 'vitest';

import {
  formatAvailabilityZone,
  formatBlockPublicAccess,
  formatEnabled,
  formatIdWithName,
  formatYesNo,
} from './vpc-format';

describe('vpc-format', () => {
  it('should join an ID and its name the way the console lists them', () => {
    expect(formatIdWithName('vpc-1', 'main')).toBe('vpc-1 | main');
    expect(formatIdWithName('vpc-1', null)).toBe('vpc-1');
    expect(formatIdWithName(null, 'main')).toBe('-');
  });

  it('should show the zone ID before the zone name', () => {
    expect(formatAvailabilityZone('us-east-1a', 'use1-az1')).toBe('use1-az1 (us-east-1a)');
    expect(formatAvailabilityZone('us-east-1a', null)).toBe('us-east-1a');
    expect(formatAvailabilityZone(null, 'use1-az1')).toBe('-');
  });

  it('should word booleans as the console does', () => {
    expect(formatEnabled(true)).toBe('Enabled');
    expect(formatEnabled(false)).toBe('Disabled');
    expect(formatYesNo(true)).toBe('Yes');
    expect(formatYesNo(undefined)).toBe('-');
  });

  it('should capitalise Block Public Access modes', () => {
    expect(formatBlockPublicAccess('off')).toBe('Off');
    expect(formatBlockPublicAccess('block-bidirectional')).toBe('Block-bidirectional');
    expect(formatBlockPublicAccess(null)).toBe('-');
  });
});
