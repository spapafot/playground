import { isDeepStrictEqual } from 'node:util';
import { changedSinceOpenedError } from '../shared/loaded-state.js';
import { isStaleLockToken } from './waf-common.js';

/** How often a save starts again after somebody else saved in the moment between. */
const MAX_ATTEMPTS = 4;

export interface LockedState<State> {
  state: State;
  lockToken: string | undefined;
}

interface LockedResource<State> {
  /** Begins the message when the save gives up, such as "Web ACL shop". */
  subject: string;
  read: () => Promise<LockedState<State>>;
  write: (state: State, lockToken: string | undefined) => Promise<unknown>;
}

/**
 * WAF replaces its resources as a whole. So each save reads the resource again, puts only the
 * user's change on top of it and writes the result with the lock token of that read. `change` gets
 * the whole resource, throws when it doesn't fit any more, and must keep every member that the
 * user didn't change. It can run again, on a newer state, when somebody else saved in between.
 */
export async function saveWithLock<State>(
  { subject, read, write }: LockedResource<State>,
  change: (state: State) => State,
): Promise<void> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const { state, lockToken } = await read();
    const changed = change(state);
    if (isDeepStrictEqual(changed, state)) return;
    try {
      await write(changed, lockToken);
      return;
    } catch (error) {
      if (!isStaleLockToken(error)) throw error;
    }
  }
  throw changedSinceOpenedError(subject);
}
