import { describe, expect, it } from 'vitest';

import { ApiError } from '../../../api/client';
import { isMissingResource } from './missing-resource';

describe('isMissingResource', () => {
  it.each([
    [404, 'InvalidRouteServerId.NotFound'],
    [400, 'VALIDATION_ERROR'],
    [400, 'InvalidRouteServerId.Malformed'],
    [400, 'NatGatewayMalformed'],
  ])('should take %s %s as a missing resource', (status, code) => {
    expect(isMissingResource(new ApiError(status, code, 'no'))).toBe(true);
  });

  it('should not take other errors as a missing resource', () => {
    expect(isMissingResource(new ApiError(400, 'InvalidParameterValue', 'no'))).toBe(false);
    expect(isMissingResource(new ApiError(500, 'InternalError', 'no'))).toBe(false);
    expect(isMissingResource(null)).toBe(false);
  });
});
