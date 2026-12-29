import { describe, expect, it } from 'vitest';

import {
  canCancelUpdate,
  canContinueRollback,
  canRollBack,
  deleteBlocker,
  driftBlocker,
  isMoving,
  matchesStatusFilter,
  statusTone,
  terminationProtectionBlocker,
  updateBlocker,
} from './stack-status';

const root = (status: string) => ({ status, parentId: null });
const nested = (status: string) => ({ status, parentId: 'arn:parent' });

describe('statusTone', () => {
  it.each([
    ['CREATE_COMPLETE', 'success'],
    ['DELETE_IN_PROGRESS', 'progress'],
    ['ROLLBACK_IN_PROGRESS', 'error'],
    ['ROLLBACK_COMPLETE', 'error'],
    ['UPDATE_ROLLBACK_COMPLETE', 'error'],
    ['DELETE_FAILED', 'error'],
    ['FAILED', 'error'],
    ['NOT_CHECKED', 'inactive'],
    ['DRIFTED', 'warning'],
    ['IN_SYNC', 'success'],
    ['UNAVAILABLE', 'inactive'],
  ])('should show %s as %s', (status, tone) => {
    expect(statusTone(status)).toBe(tone);
  });
});

describe('isMoving', () => {
  it('should not wait for a stack that waits for its change set', () => {
    expect(isMoving('REVIEW_IN_PROGRESS')).toBe(false);
    expect(isMoving('UPDATE_COMPLETE_CLEANUP_IN_PROGRESS')).toBe(true);
    expect(isMoving('UPDATE_COMPLETE')).toBe(false);
  });
});

describe('matchesStatusFilter', () => {
  it.each([
    ['active', ['CREATE_COMPLETE', 'DELETE_FAILED', 'REVIEW_IN_PROGRESS']],
    ['complete', ['CREATE_COMPLETE']],
    ['failed', ['DELETE_FAILED']],
    ['deleted', ['DELETE_COMPLETE']],
    ['in-progress', ['REVIEW_IN_PROGRESS']],
  ] as const)('should filter by %s', (filter, expected) => {
    const statuses = ['CREATE_COMPLETE', 'DELETE_FAILED', 'DELETE_COMPLETE', 'REVIEW_IN_PROGRESS'];

    expect(statuses.filter((status) => matchesStatusFilter(status, filter))).toEqual(expected);
  });
});

describe('the actions of a stack', () => {
  it.each(['CREATE_COMPLETE', 'UPDATE_ROLLBACK_COMPLETE', 'UPDATE_FAILED', 'CREATE_FAILED'])(
    'should allow an update in %s',
    (status) => {
      expect(updateBlocker(root(status))).toBeNull();
    },
  );

  it.each([
    ['ROLLBACK_COMPLETE', 'only be deleted'],
    ['DELETE_FAILED', 'only be deleted'],
    ['UPDATE_ROLLBACK_FAILED', 'Continue the update rollback'],
    ['REVIEW_IN_PROGRESS', 'Execute one of its change sets'],
    ['UPDATE_IN_PROGRESS', 'Wait until'],
    ['DELETE_COMPLETE', 'deleted'],
  ])('should say why %s has no update', (status, reason) => {
    expect(updateBlocker(root(status))).toContain(reason);
  });

  it('should send the user of a nested stack to its root stack', () => {
    expect(updateBlocker(nested('CREATE_COMPLETE'))).toContain('root stack');
    expect(terminationProtectionBlocker(nested('CREATE_COMPLETE'))).toContain('root stack');
    expect(terminationProtectionBlocker(root('CREATE_COMPLETE'))).toBeNull();
  });

  it.each([
    ['CREATE_IN_PROGRESS', true],
    ['ROLLBACK_COMPLETE', true],
    ['DELETE_FAILED', true],
    ['UPDATE_IN_PROGRESS', false],
    ['UPDATE_COMPLETE', true],
    ['DELETE_IN_PROGRESS', false],
    ['DELETE_COMPLETE', false],
  ])('should know whether %s can be deleted', (status, canDelete) => {
    expect(deleteBlocker({ status }) === null).toBe(canDelete);
  });

  it('should offer the ways out of a failed or running update', () => {
    expect(canCancelUpdate({ status: 'UPDATE_IN_PROGRESS' })).toBe(true);
    expect(canCancelUpdate({ status: 'UPDATE_ROLLBACK_IN_PROGRESS' })).toBe(false);
    expect(canContinueRollback({ status: 'UPDATE_ROLLBACK_FAILED' })).toBe(true);
    expect(canRollBack({ status: 'UPDATE_FAILED' })).toBe(true);
    expect(canRollBack({ status: 'ROLLBACK_FAILED' })).toBe(false);
  });

  it('should check only stacks at rest for drift', () => {
    expect(driftBlocker({ status: 'UPDATE_COMPLETE' })).toBeNull();
    expect(driftBlocker({ status: 'IMPORT_COMPLETE' })).toBeNull();
    expect(driftBlocker({ status: 'UPDATE_IN_PROGRESS' })).toContain('Wait until');
    expect(driftBlocker({ status: 'ROLLBACK_COMPLETE' })).toContain('ROLLBACK_COMPLETE');
  });
});
