import { isDeepStrictEqual } from 'node:util';
import { changedSinceOpenedError } from '../shared/loaded-state.js';
import { isStaleETag } from './cloudfront-errors.js';

/** How often a save starts again after somebody else saved in the moment between. */
const MAX_ATTEMPTS = 4;

export interface VersionedState<State> {
  state: State;
  eTag: string | undefined;
}

interface VersionedResource<State> {
  /** Begins the message when the save gives up, such as "Distribution E1". */
  subject: string;
  read: () => Promise<VersionedState<State>>;
  write: (state: State, eTag: string | undefined) => Promise<unknown>;
}

/** Runs `attempt` again when the ETag that it read was an old one at the moment of its write. */
async function retryWhileStale(subject: string, attempt: () => Promise<void>): Promise<void> {
  for (let count = 1; count <= MAX_ATTEMPTS; count += 1) {
    try {
      await attempt();
      return;
    } catch (error) {
      if (!isStaleETag(error)) throw error;
    }
  }
  throw changedSinceOpenedError(subject);
}

/**
 * CloudFront replaces its resources as a whole. So each save reads the resource again, puts only
 * the user's change on top of it and writes the result with the ETag of that read. `change` gets
 * the whole resource, throws when it doesn't fit any more, and must keep every member that the
 * user didn't change. It can run again, on a newer state, when somebody else saved in between.
 */
export async function saveWithETag<State>(
  { subject, read, write }: VersionedResource<State>,
  change: (state: State) => State,
): Promise<void> {
  await retryWhileStale(subject, async () => {
    const { state, eTag } = await read();
    const changed = change(state);
    if (!isDeepStrictEqual(changed, state)) await write(changed, eTag);
  });
}

/** Deletes with the ETag of a fresh read, also when somebody else saved in between. */
export async function deleteWithETag(
  subject: string,
  readETag: () => Promise<string | undefined>,
  remove: (eTag: string | undefined) => Promise<unknown>,
): Promise<void> {
  await retryWhileStale(subject, async () => {
    await remove(await readETag());
  });
}
