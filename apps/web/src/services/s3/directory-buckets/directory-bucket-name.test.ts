import { describe, expect, it } from 'vitest';

import { baseNameError } from './directory-bucket-name';

describe('baseNameError', () => {
  it('should accept a base name that follows the rules', () => {
    expect(baseNameError('logs-2026')).toBeUndefined();
  });

  it('should refuse the prefixes S3 reserves', () => {
    expect(baseNameError('xn--logs')).toBe('Bucket name must not start with "xn--".');
    expect(baseNameError('sthree-logs')).toBe('Bucket name must not start with "sthree-".');
    expect(baseNameError('amzn-s3-demo-logs')).toBe(
      'Bucket name must not start with "amzn-s3-demo-".',
    );
  });
});
