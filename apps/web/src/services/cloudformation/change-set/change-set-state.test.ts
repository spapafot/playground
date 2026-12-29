import { describe, expect, it } from 'vitest';

import { changeSetDetail, changeSetIdOf } from '../cloudformation-test-data';
import { changesNoResource, executionBlocker } from './change-set-state';

describe('executionBlocker', () => {
  it.each([
    ['AVAILABLE', {}, null],
    ['UNAVAILABLE', { status: 'FAILED' }, 'nothing to execute'],
    ['UNAVAILABLE', { status: 'CREATE_IN_PROGRESS' }, 'Wait until the change set is created'],
    ['UNAVAILABLE', { rootChangeSetId: changeSetIdOf('root') }, 'root stack'],
    ['EXECUTE_IN_PROGRESS', {}, 'is being executed'],
    ['EXECUTE_COMPLETE', {}, 'executed already'],
    ['EXECUTE_FAILED', {}, 'Create a new one'],
    ['OBSOLETE', {}, 'The stack was changed'],
  ])('should explain %s', (executionStatus, change, reason) => {
    const blocker = executionBlocker(
      changeSetDetail('shop', 'bigger', { executionStatus, ...change }),
    );

    if (reason === null) expect(blocker).toBeNull();
    else expect(blocker).toContain(reason);
  });
});

describe('changesNoResource', () => {
  it('should be true only for a change set that was created', () => {
    expect(changesNoResource(changeSetDetail('shop', 'bigger'))).toBe(true);
    expect(changesNoResource(changeSetDetail('shop', 'bigger', { status: 'FAILED' }))).toBe(false);
    expect(
      changesNoResource(changeSetDetail('shop', 'bigger', { changes: [{ type: 'Resource' }] })),
    ).toBe(false);
  });
});
