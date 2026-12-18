const TRANSITION_SUFFIX = 'ING';
const ENDED_REPLAY_STATES = ['COMPLETED', 'CANCELLED', 'FAILED'];

/** CREATING and UPDATING archives, and STARTING, RUNNING and CANCELLING replays. */
export function isInTransition(state: string): boolean {
  return state.endsWith(TRANSITION_SUFFIX);
}

export function isReplayCancellable(state: string): boolean {
  return state === 'STARTING' || state === 'RUNNING';
}

export function hasReplayEnded(state: string): boolean {
  return ENDED_REPLAY_STATES.includes(state);
}

/** "Create failed" for CREATE_FAILED. */
export function formatState(state: string): string {
  const text = state.replaceAll('_', ' ').toLowerCase();
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}
