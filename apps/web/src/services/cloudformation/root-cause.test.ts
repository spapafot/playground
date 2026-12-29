import { describe, expect, it } from 'vitest';

import type { StackEvent } from './cloudformation-types';
import { findRootCause, groupByOperation, validationFailuresOf } from './root-cause';

function event(id: string, operationId: string, status: string, change = {}): StackEvent {
  return {
    id,
    operationId,
    operationType: null,
    timestamp: null,
    logicalId: id,
    physicalId: null,
    resourceType: null,
    status,
    statusReason: null,
    detailedStatus: null,
    validation: null,
    ...change,
  };
}

const CREATED = event('stack', 'create', 'CREATE_COMPLETE');
const FAILED_CREATE = [
  event('topic', 'create', 'CREATE_FAILED', { statusReason: 'Resource creation cancelled' }),
  event('table', 'create', 'CREATE_FAILED', { statusReason: 'It is taken' }),
  event('queue', 'create', 'CREATE_FAILED', { statusReason: 'The name is not valid' }),
  event('stack', 'create', 'CREATE_IN_PROGRESS'),
];

describe('groupByOperation', () => {
  it('should keep the order of the operations and of their events', () => {
    const events = [event('c', '2', 'A'), event('b', '1', 'A'), event('a', '1', 'A')];

    expect(groupByOperation(events)).toEqual([
      { id: '2', events: [events[0]] },
      { id: '1', events: [events[1], events[2]] },
    ]);
  });
});

describe('findRootCause', () => {
  it('should find the first failure, not the ones that follow from it', () => {
    expect(findRootCause(FAILED_CREATE)?.id).toBe('queue');
  });

  it('should skip a resource that was only cancelled', () => {
    const cancelledFirst = [FAILED_CREATE[1], FAILED_CREATE[0]] as StackEvent[];

    expect(findRootCause(cancelledFirst)?.id).toBe('table');
  });

  it('should look behind the rollback that the failure started', () => {
    const rollback = [
      event('stack', 'rollback', 'ROLLBACK_COMPLETE'),
      event('queue', 'rollback', 'DELETE_COMPLETE'),
    ];

    expect(findRootCause([...rollback, ...FAILED_CREATE])?.id).toBe('queue');
  });

  it('should look behind a change set, whose creation has no status', () => {
    const changeSet = event('', 'change-set', '', { logicalId: null, status: null });

    expect(findRootCause([changeSet, ...FAILED_CREATE])?.id).toBe('queue');
  });

  it('should find nothing once a later operation went well', () => {
    const update = event('stack', 'update', 'UPDATE_COMPLETE');

    expect(findRootCause([update, ...FAILED_CREATE])).toBeNull();
    expect(findRootCause([CREATED])).toBeNull();
    expect(findRootCause([])).toBeNull();
  });
});

describe('validationFailuresOf', () => {
  it('should find the failures of the same operation only', () => {
    const failure = {
      logicalId: 'Queue',
      resourceType: 'AWS::SQS::Queue',
      name: 'PROPERTY_VALIDATION',
      path: '/Resources/Queue/Properties',
      reason: 'The name is too long',
    };
    const stackEvent = event('stack', 'update', 'UPDATE_FAILED');
    const events = [
      stackEvent,
      event('a', 'update', '', { validation: failure }),
      event('b', 'create', '', { validation: { ...failure, logicalId: 'Old' } }),
    ];

    expect(validationFailuresOf(stackEvent, events)).toEqual([failure]);
  });
});
