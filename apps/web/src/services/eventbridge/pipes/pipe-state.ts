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
