import { describe, expect, it } from 'vitest';

import { logGroupArn, toDestinationArn, validateAccessLog } from './access-log-model';

describe('toDestinationArn', () => {
  it('should turn a log group name into its ARN', () => {
    expect(toDestinationArn(' access ')).toBe(logGroupArn('access'));
  });

  it('should drop the ":*" that log group ARNs from CloudWatch end in', () => {
    expect(toDestinationArn(`${logGroupArn('access')}:*`)).toBe(logGroupArn('access'));
  });
});

describe('validateAccessLog', () => {
  it('should accept a log group ARN and a format with the request ID', () => {
    expect(validateAccessLog(logGroupArn('access'), '$context.requestId')).toEqual({});
  });

  it('should refuse an ARN of another service', () => {
    // Act
    const errors = validateAccessLog('arn:aws:s3:::bucket', '$context.extendedRequestId');

    // Assert
    expect(errors.destination).toBe(
      'Enter a log group name or its ARN (arn:aws:logs:<region>:<account>:log-group:<name>).',
    );
    expect(errors.format).toBeUndefined();
  });
});
