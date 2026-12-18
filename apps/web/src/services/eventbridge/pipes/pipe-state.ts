import type { PipeState } from './pipe-types';

const TRANSITION_SUFFIX = 'ING';
const RUNNING = 'RUNNING';

/** CREATING, UPDATING, DELETING, STARTING and STOPPING end by themselves within seconds. */
export function isPipeInTransition(state: PipeState): boolean {
  return state.endsWith(TRANSITION_SUFFIX) && state !== RUNNING;
}

/** "Create failed" for CREATE_FAILED. */
export function formatPipeState(state: PipeState): string {
  const text = state.replaceAll('_', ' ').toLowerCase();
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** States from which StartPipe or StopPipe can't help: the pipe has to be edited or deleted. */
const BROKEN_STATES: Record<string, string> = {
  CREATE_FAILED: 'The pipe was not created. Edit it to fix the cause, or delete it.',
  UPDATE_FAILED: 'The last update failed. Edit the pipe to fix it.',
  DELETE_FAILED: 'The pipe could not be deleted. Delete it again.',
  CREATE_ROLLBACK_FAILED: 'The pipe was not created. Delete it.',
  UPDATE_ROLLBACK_FAILED: 'The last update failed. Edit the pipe to fix it.',
  DELETE_ROLLBACK_FAILED: 'The pipe could not be deleted. Delete it again.',
};

/** STOP_FAILED leaves the pipe running, so Stop is offered again. */
const STOPPABLE_STATES = new Set([RUNNING, 'STOP_FAILED']);

export interface PipeToggle {
  label: 'Start' | 'Stop';
  /** Set when the button must be off, with the reason it shows. */
  disabledReason?: string;
}

/** The Start or Stop button of a pipe in this state. */
export function pipeToggle(state: PipeState): PipeToggle {
  const label = STOPPABLE_STATES.has(state) ? 'Stop' : 'Start';
  if (isPipeInTransition(state)) {
    return { label, disabledReason: `The pipe is ${formatPipeState(state).toLowerCase()}.` };
  }
  const brokenReason = BROKEN_STATES[state];
  return brokenReason === undefined ? { label } : { label, disabledReason: brokenReason };
}
