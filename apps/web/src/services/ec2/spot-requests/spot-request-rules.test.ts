import { describe, expect, it } from 'vitest';

import {
  canCancel,
  canModifyCapacity,
  isBelowTarget,
  isChanging,
  requestTypeOf,
} from './spot-request-rules';
import { createFleetRequest, createInstanceRequest } from './spot-requests-test-data';

describe('spot request rules', () => {
  it('should tell a fleet from a single instance request', () => {
    expect(requestTypeOf(createFleetRequest())).toBe('fleet');
    expect(requestTypeOf(createInstanceRequest())).toBe('instance');
  });

  it('should allow a new capacity only for an active fleet that maintains it', () => {
    expect(canModifyCapacity(createFleetRequest())).toBe(true);
    expect(canModifyCapacity(createFleetRequest({ persistence: 'request' }))).toBe(false);
    expect(canModifyCapacity(createFleetRequest({ state: 'cancelled' }))).toBe(false);
    expect(canModifyCapacity(createInstanceRequest({ persistence: 'persistent' }))).toBe(false);
  });

  it('should let a fleet that kept its instances be cancelled once more', () => {
    expect(canCancel(createFleetRequest({ state: 'cancelled_running' }))).toBe(true);
    expect(canCancel(createFleetRequest({ state: 'cancelled_terminating' }))).toBe(false);
    expect(canCancel(createFleetRequest({ state: 'cancelled' }))).toBe(false);
  });

  it('should follow a request only while it settles', () => {
    expect(isChanging(createFleetRequest({ state: 'submitted' }))).toBe(true);
    expect(isChanging(createInstanceRequest({ statusCode: 'pending-evaluation' }))).toBe(true);
    expect(isChanging(createFleetRequest())).toBe(false);
  });

  it('should report a maintained fleet below its target capacity', () => {
    expect(isBelowTarget(createFleetRequest({}, { fulfilledCapacity: 1 }))).toBe(true);
    expect(isBelowTarget(createFleetRequest())).toBe(false);
    expect(
      isBelowTarget(createFleetRequest({ persistence: 'request' }, { fulfilledCapacity: 1 })),
    ).toBe(false);
  });
});
