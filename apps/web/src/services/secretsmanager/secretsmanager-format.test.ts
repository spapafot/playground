import { describe, expect, it } from 'vitest';

import {
  formatEncryptionKey,
  formatOwningService,
  formatRotationSchedule,
  formatUtcDate,
  formatUtcDateTime,
  formatWindowDuration,
  lambdaFunctionName,
} from './secretsmanager-format';
import { CUSTOMER_KEY_ARN, encryptionKeys } from './secretsmanager-test-data';

describe('Secrets Manager formats', () => {
  it('should show UTC days and times as the console does', () => {
    expect(formatUtcDate('2026-11-21T00:00:00.000Z')).toBe('November 21, 2026');
    expect(formatUtcDateTime('2026-11-21T08:47:08.427Z')).toBe('November 21, 2026 at 08:47:08');
    expect(formatUtcDateTime(null)).toBe('-');
  });

  it('should name the default key however it is stored', () => {
    expect(formatEncryptionKey(null)).toBe('aws/secretsmanager');
    expect(formatEncryptionKey('alias/aws/secretsmanager')).toBe('aws/secretsmanager');
  });

  it('should name a customer key by its alias, else by its key ID', () => {
    expect(formatEncryptionKey(CUSTOMER_KEY_ARN, encryptionKeys)).toBe('lc-app');
    expect(formatEncryptionKey(CUSTOMER_KEY_ARN)).toBe('0deb5478-348d-414d-872f-ec813e02f0c4');
  });

  it('should spell out the owning service', () => {
    expect(formatOwningService('rds')).toBe('Amazon RDS');
    expect(formatOwningService('other')).toBe('other');
  });

  it('should show the rotation schedule and window', () => {
    const base = {
      enabled: true,
      lambdaArn: null,
      scheduleExpression: null,
      duration: null,
      lastRotatedDate: null,
      nextRotationDate: null,
    };
    expect(formatRotationSchedule({ ...base, automaticallyAfterDays: 7 })).toBe('Every 7 days');
    expect(
      formatRotationSchedule({
        ...base,
        automaticallyAfterDays: null,
        scheduleExpression: 'rate(4 hours)',
      }),
    ).toBe('rate(4 hours)');
    expect(formatWindowDuration('3h')).toBe('3 hours');
    expect(formatWindowDuration(null)).toBe('-');
  });

  it('should read the function name from a Lambda ARN', () => {
    expect(lambdaFunctionName('arn:aws:lambda:us-east-1:000000000000:function:rotate:live')).toBe(
      'rotate',
    );
  });
});
