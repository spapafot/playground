import { describe, expect, it } from 'vitest';

import { scheduledAction } from './asg-test-data';
import {
  createScheduledActionDraft,
  CRON,
  ONCE,
  toScheduledActionDraft,
  toScheduledActionInput,
  validateScheduledAction,
  type ScheduledActionDraft,
} from './scheduled-action-form';

const NOW = Date.parse('2026-12-23T12:00:00Z');

function draft(changes: Partial<ScheduledActionDraft> = {}): ScheduledActionDraft {
  return {
    ...createScheduledActionDraft(),
    name: 'nightly',
    desiredCapacity: '1',
    timeZone: 'Europe/Athens',
    startAt: { date: '2026-12-24', time: '09:00:00' },
    ...changes,
  };
}

describe('validateScheduledAction', () => {
  it('should accept an action that runs once in the future', () => {
    expect(validateScheduledAction(draft(), [], NOW)).toEqual({});
  });

  it('should read the start time in the chosen time zone', () => {
    // 13:30 in Athens is 11:30 UTC, half an hour ago
    const past = draft({ startAt: { date: '2026-12-23', time: '13:30:00' } });

    expect(validateScheduledAction(past, [], NOW).startAt).toBe(
      'The start time must be in the future.',
    );
    expect(validateScheduledAction({ ...past, timeZone: 'UTC' }, [], NOW).startAt).toBeUndefined();
  });

  it('should ask for at least one size', () => {
    expect(validateScheduledAction(draft({ desiredCapacity: '' }), [], NOW)).toEqual({
      desiredCapacity: 'Enter at least one of desired capacity, min and max.',
    });
  });

  it('should refuse a cron expression without five fields', () => {
    const errors = validateScheduledAction(
      draft({ recurrence: CRON, cronExpression: '0 9 * *' }),
      [],
      NOW,
    );

    expect(errors.cronExpression).toContain('Enter five fields');
  });

  it('should refuse a taken name', () => {
    expect(validateScheduledAction(draft(), ['nightly'], NOW).name).toBe(
      'A scheduled action with this name already exists.',
    );
  });
});

describe('toScheduledActionInput', () => {
  it('should send the start time as an instant and no end for an action that runs once', () => {
    const input = toScheduledActionInput(
      draft({ recurrence: ONCE, endAt: { date: '2026-12-25', time: '09:00:00' } }),
    );

    expect(input).toEqual({
      name: 'nightly',
      desiredCapacity: 1,
      minSize: undefined,
      maxSize: undefined,
      recurrence: undefined,
      timeZone: 'Europe/Athens',
      startTime: '2026-12-24T07:00:00.000Z',
      endTime: undefined,
    });
  });

  it('should give back the action it was read from', () => {
    const action = scheduledAction();

    expect(toScheduledActionInput(toScheduledActionDraft(action))).toEqual({
      name: action.name,
      desiredCapacity: undefined,
      minSize: 1,
      maxSize: 3,
      recurrence: '0 9 * * 1-5',
      timeZone: 'Europe/Athens',
      startTime: '2026-12-24T07:00:00.000Z',
      endTime: undefined,
    });
  });
});
