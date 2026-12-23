import { describe, expect, it } from 'vitest';

import {
  defaultHealthCheck,
  validateHealthCheck,
  type HealthCheckTarget,
} from './HealthCheckFields';

const APPLICATION: HealthCheckTarget = {
  targetType: 'ip',
  protocol: 'HTTP',
  protocolVersion: 'HTTP1',
};
const GRPC: HealthCheckTarget = { ...APPLICATION, protocolVersion: 'GRPC' };
const NETWORK: HealthCheckTarget = { targetType: 'ip', protocol: 'TCP' };
const GATEWAY: HealthCheckTarget = { targetType: 'ip', protocol: 'GENEVE' };
const LAMBDA: HealthCheckTarget = { ...GRPC, targetType: 'lambda' };

describe('defaultHealthCheck', () => {
  it.each([
    { group: 'an HTTP', target: APPLICATION, path: '/', successCodes: '200' },
    { group: 'a gRPC', target: GRPC, path: '/AWS.ALB/healthcheck', successCodes: '12' },
    { group: 'a TCP', target: NETWORK, path: '/', successCodes: '200-399' },
    { group: 'a Lambda', target: LAMBDA, path: '/', successCodes: '200' },
  ])('should have the codes and path of $group group', ({ target, path, successCodes }) => {
    // Act
    const healthCheck = defaultHealthCheck(target);

    // Assert
    expect(healthCheck).toMatchObject({ path, successCodes });
    expect(validateHealthCheck(healthCheck, target)).toEqual({});
  });
});

describe('validateHealthCheck', () => {
  it.each([
    { target: APPLICATION, codes: '200,202, 300-499', expected: undefined },
    { target: APPLICATION, codes: '500', expected: /^Enter HTTP codes from 200 to 499/ },
    { target: APPLICATION, codes: 'abc', expected: /^Enter HTTP codes/ },
    { target: APPLICATION, codes: '299-200', expected: /^Enter HTTP codes/ },
    { target: APPLICATION, codes: '200-', expected: /^Enter HTTP codes/ },
    { target: APPLICATION, codes: '', expected: /^Enter HTTP codes/ },
    { target: GRPC, codes: '0,12-99', expected: undefined },
    { target: GRPC, codes: '200', expected: /^Enter gRPC codes from 0 to 99/ },
    { target: NETWORK, codes: '599', expected: undefined },
    { target: GATEWAY, codes: '400', expected: /^Enter HTTP codes from 200 to 399/ },
  ])('should check the codes "$codes" of a $target.protocol group', (testCase) => {
    // Arrange
    const { target, codes, expected } = testCase;
    const draft = { ...defaultHealthCheck(target), protocol: 'HTTP', successCodes: codes };

    // Act
    const { successCodes } = validateHealthCheck(draft, target);

    // Assert
    if (expected) expect(successCodes).toMatch(expected);
    else expect(successCodes).toBeUndefined();
  });
});
