import { describe, expect, it } from 'vitest';

import {
  formatEndpointAddress,
  formatEngine,
  formatPort,
  formatStatus,
  formatStorage,
  statusIndicatorType,
} from './rds-format';

describe('rds-format', () => {
  it('should name engines as the console lists them', () => {
    expect(formatEngine('aurora-postgresql')).toBe('Aurora PostgreSQL');
    expect(formatEngine('mysql')).toBe('MySQL Community');
  });

  it('should keep an engine Playground has no name for', () => {
    expect(formatEngine('db2-se')).toBe('db2-se');
  });

  it('should capitalise a status and keep its hyphens', () => {
    expect(formatStatus('backing-up')).toBe('Backing-up');
    expect(formatStatus('')).toBe('-');
  });

  it.each([
    ['available', 'success'],
    ['stopped', 'stopped'],
    ['creating', 'in-progress'],
    ['failed', 'error'],
  ] as const)('should show %s as %s', (status, type) => {
    expect(statusIndicatorType(status)).toBe(type);
  });

  it('should show a missing endpoint, port and storage as a dash', () => {
    expect(formatEndpointAddress(null)).toBe('-');
    expect(formatPort(null)).toBe('-');
    expect(formatStorage(null)).toBe('-');
  });

  it('should show a published port and storage size', () => {
    expect(formatPort(9300)).toBe('9300');
    expect(formatStorage(20)).toBe('20 GiB');
  });
});
