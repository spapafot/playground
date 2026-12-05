import { describe, expect, it } from 'vitest';

import {
  buildCreateLogGroupInput,
  createDefaultLogGroupValues,
  hasCreateLogGroupErrors,
  validateCreateLogGroup,
} from './create-log-group-model';

describe('validateCreateLogGroup', () => {
  it('should ask for a name when it is empty', () => {
    expect(validateCreateLogGroup(createDefaultLogGroupValues()).name).toBe(
      'Enter a log group name.',
    );
  });

  it('should accept slashes and number signs, as Lambda log group names use', () => {
    const values = { ...createDefaultLogGroupValues(), name: '/aws/lambda/my-fn#1' };

    expect(hasCreateLogGroupErrors(values)).toBe(false);
  });

  it('should reject characters CreateLogGroup refuses', () => {
    const values = { ...createDefaultLogGroupValues(), name: 'my group!' };

    expect(validateCreateLogGroup(values).name).toMatch(/can only contain/);
  });

  it('should flag a tag row without a key', () => {
    const values = {
      ...createDefaultLogGroupValues(),
      name: 'orders',
      tags: [{ key: '', value: 'x' }],
    };

    expect(validateCreateLogGroup(values).tagKeys).toEqual({ 0: 'Enter a tag key.' });
  });
});

describe('buildCreateLogGroupInput', () => {
  it('should send "Never expire" as null and leave out empty optional fields', () => {
    const values = { ...createDefaultLogGroupValues(), name: ' /lc-logs/orders ' };

    expect(buildCreateLogGroupInput(values)).toEqual({
      name: '/lc-logs/orders',
      retentionInDays: null,
      logGroupClass: 'STANDARD',
      deletionProtection: false,
    });
  });

  it('should send the chosen retention, class, key, protection and tags', () => {
    // Arrange
    const values = {
      name: 'orders',
      retention: '14',
      logGroupClass: 'INFREQUENT_ACCESS' as const,
      kmsKeyId: 'arn:aws:kms:us-east-1:000000000000:key/1',
      deletionProtection: true,
      tags: [{ key: 'team', value: 'orders' }],
    };

    // Act
    const input = buildCreateLogGroupInput(values);

    // Assert
    expect(input).toEqual({
      name: 'orders',
      retentionInDays: 14,
      logGroupClass: 'INFREQUENT_ACCESS',
      kmsKeyId: 'arn:aws:kms:us-east-1:000000000000:key/1',
      deletionProtection: true,
      tags: { team: 'orders' },
    });
  });
});
