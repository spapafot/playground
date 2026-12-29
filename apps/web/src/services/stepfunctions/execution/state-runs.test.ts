import { describe, expect, it } from 'vitest';

import type { ExecutionEvent } from '../stepfunctions-types';
import { collectStateRuns, countTransitions } from './state-runs';

const START_MS = Date.parse('2026-12-29T10:00:00.000Z');

/**
 * Events as the emulator writes them: "<type> <name>", with the ID of the event before. The name
 * is the first detail; more can follow.
 */
type Written = string | [text: string, more: Record<string, unknown>];

function eventsOf(...written: Written[]): ExecutionEvent[] {
  return written.map((entry, index) => {
    const [text, more] = typeof entry === 'string' ? [entry, {}] : entry;
    const [type = '', name] = text.split(' ');
    return {
      id: index + 1,
      previousEventId: index,
      type,
      timestamp: new Date(START_MS + index * 1000).toISOString(),
      details: { ...(name && { name }), ...more },
    };
  });
}

function summary(events: readonly ExecutionEvent[]): string[] {
  return collectStateRuns(events).runs.map(({ name, status }) => `${name} ${status}`);
}

/** The names of the states that the events went to, by the ID of the event. */
function namesByEvent(events: readonly ExecutionEvent[]): Record<number, string> {
  const { runByEventId } = collectStateRuns(events);
  return Object.fromEntries([...runByEventId].map(([id, { name }]) => [id, name]));
}

describe('collectStateRuns', () => {
  it('should read the data and the times of a state that succeeded', () => {
    const { runs } = collectStateRuns(
      eventsOf(
        'ExecutionStarted',
        ['PassStateEntered Finish', { input: '{"a":1}' }],
        ['PassStateExited Finish', { output: '{"b":2}' }],
        'ExecutionSucceeded',
      ),
    );

    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      id: 2,
      name: 'Finish',
      type: 'Pass',
      status: 'SUCCEEDED',
      enteredAt: '2026-12-29T10:00:01.000Z',
      exitedAt: '2026-12-29T10:00:02.000Z',
      input: '{"a":1}',
      output: '{"b":2}',
    });
  });

  it('should keep the turns of a state in a Map apart', () => {
    const turn = (index: number): Written[] => [
      'TaskStateEntered Send',
      'TaskScheduled',
      'TaskStarted',
      'TaskSucceeded',
      ['TaskStateExited Send', { output: String(index) }],
      ['MapIterationSucceeded Each', { index }],
    ];

    const { runs } = collectStateRuns(
      eventsOf(
        'ExecutionStarted',
        'MapStateEntered Each',
        'MapStateStarted',
        'MapIterationStarted Each',
        'MapIterationStarted Each',
        ...turn(0),
        ...turn(1),
        'MapStateSucceeded',
        'MapStateExited Each',
        'ExecutionSucceeded',
      ),
    );

    expect(runs.map(({ name, output, events }) => [name, output, events.length])).toEqual([
      ['Each', null, 8],
      ['Send', '0', 5],
      ['Send', '1', 5],
    ]);
  });

  it('should give the events of simultaneous tasks to the task that waits for them', () => {
    const events = eventsOf(
      'ExecutionStarted',
      'ParallelStateEntered Both',
      'ParallelStateStarted',
      'TaskStateEntered Slow',
      'TaskStateEntered Fast',
      'TaskScheduled',
      'TaskScheduled',
      'TaskStarted',
      'TaskStarted',
      'TaskSucceeded',
      'TaskStateExited Fast',
      'TaskSucceeded',
      'TaskStateExited Slow',
      'ParallelStateSucceeded',
      'ParallelStateExited Both',
      'ExecutionSucceeded',
    );

    expect(namesByEvent(events)).toMatchObject({
      6: 'Slow',
      7: 'Fast',
      8: 'Slow',
      9: 'Fast',
      10: 'Fast',
      12: 'Slow',
    });
    expect(summary(events)).toEqual(['Both SUCCEEDED', 'Slow SUCCEEDED', 'Fast SUCCEEDED']);
  });

  it('should show a retried task that succeeded without the error of the first try', () => {
    const { runs } = collectStateRuns(
      eventsOf(
        'ExecutionStarted',
        'TaskStateEntered Call',
        'TaskScheduled',
        'TaskStarted',
        ['TaskFailed', { error: 'Busy' }],
        'TaskScheduled',
        'TaskStarted',
        'TaskSucceeded',
        'TaskStateExited Call',
      ),
    );

    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: 'SUCCEEDED', error: null });
  });

  it('should show a task that waits for its next try as in progress', () => {
    const events = eventsOf(
      'ExecutionStarted',
      'TaskStateEntered Call',
      'TaskScheduled',
      'TaskStarted',
      'TaskFailed',
    );

    expect(summary(events)).toEqual(['Call IN_PROGRESS']);
  });

  it('should show an error that was caught, and the one that ended the execution', () => {
    const caught = eventsOf(
      'ExecutionStarted',
      'TaskStateEntered Call',
      'TaskScheduled',
      'TaskStarted',
      ['TaskFailed', { error: 'Broken', cause: 'No such queue' }],
      'TaskStateExited Call',
      'FailStateEntered Stop',
      ['ExecutionFailed', { error: 'Example', cause: 'Asked to fail' }],
    );

    const { runs } = collectStateRuns(caught);

    expect(runs[0]).toMatchObject({ name: 'Call', status: 'CAUGHT_ERROR', error: 'Broken' });
    expect(runs[1]).toMatchObject({ name: 'Stop', status: 'FAILED', error: 'Example' });
  });

  it('should cancel the other branches of a Parallel state that failed', () => {
    const events = eventsOf(
      'ExecutionStarted',
      'ParallelStateEntered Both',
      'ParallelStateStarted',
      'TaskStateEntered Call',
      'WaitStateEntered Pause',
      'TaskScheduled',
      'TaskStarted',
      ['TaskFailed', { error: 'Broken' }],
      'WaitStateAborted',
      ['ParallelStateFailed', { error: 'Broken' }],
      ['ExecutionFailed', { error: 'Broken' }],
    );

    expect(summary(events)).toEqual(['Both FAILED', 'Call FAILED', 'Pause CANCELED']);
  });

  it('should cancel the state that a stopped execution was in', () => {
    const { runs } = collectStateRuns(
      eventsOf('ExecutionStarted', 'WaitStateEntered Pause', 'ExecutionAborted'),
    );

    expect(runs[0]).toMatchObject({ status: 'CANCELED', exitedAt: '2026-12-29T10:00:02.000Z' });
  });

  it('should take the failed task up again after a redrive', () => {
    const events = eventsOf(
      'ExecutionStarted',
      'TaskStateEntered Call',
      'TaskScheduled',
      'TaskStarted',
      ['TaskFailed', { error: 'Broken' }],
      ['ExecutionFailed', { error: 'Broken' }],
      'ExecutionRedriven',
      'TaskScheduled',
      'TaskStarted',
    );
    // The first event after a redrive points at the one that entered the state
    const redriven = events.map((event) =>
      event.id === 8 ? { ...event, previousEventId: 2 } : event,
    );

    expect(summary(redriven)).toEqual(['Call IN_PROGRESS']);
    expect(namesByEvent(redriven)[8]).toBe('Call');
  });

  it('should merge a state that a retry inside a Parallel state enters again', () => {
    const events = eventsOf(
      'ExecutionStarted',
      'ParallelStateEntered Both',
      'ParallelStateStarted',
      'TaskStateEntered Call',
      'TaskScheduled',
      'TaskStarted',
      'TaskFailed',
      'ParallelStateStarted',
      'TaskStateEntered Call',
      'TaskScheduled',
      'TaskStarted',
      'TaskSucceeded',
      'TaskStateExited Call',
    );

    expect(summary(events)).toEqual(['Both IN_PROGRESS', 'Call SUCCEEDED']);
  });

  it('should fail each iteration of a Map on its own', () => {
    const failedTurn: Written[] = [
      'TaskStateEntered Call',
      'TaskScheduled',
      'TaskStarted',
      ['TaskFailed', { error: 'Broken' }],
      'MapIterationFailed Each',
    ];
    const events = eventsOf(
      'ExecutionStarted',
      'MapStateEntered Each',
      'MapStateStarted',
      ...failedTurn,
      ...failedTurn,
      'TaskStateAborted',
      ['MapStateFailed', { error: 'Broken' }],
      'MapStateExited Each',
      'PassStateEntered Repair',
    );

    expect(summary(events)).toEqual([
      'Each CAUGHT_ERROR',
      'Call FAILED',
      'Call FAILED',
      'Repair IN_PROGRESS',
    ]);
  });

  it('should read the first part of a history', () => {
    const events = eventsOf('ExecutionStarted', 'TaskStateEntered Call', 'TaskScheduled');

    expect(summary(events)).toEqual(['Call IN_PROGRESS']);
  });
});

describe('countTransitions', () => {
  it('should count the start, the end and each state that was entered', () => {
    const events = eventsOf(
      'ExecutionStarted',
      'ChoiceStateEntered Check',
      'ChoiceStateExited Check',
      'FailStateEntered Stop',
      'ExecutionFailed',
    );

    expect(countTransitions(events)).toBe(4);
  });
});
