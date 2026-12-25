import { isDeepStrictEqual } from 'node:util';

const HTTP_CONFLICT = 409;

/**
 * The answer to a save that was built from a state that is no longer the current one, so it would
 * undo a change made elsewhere. `subject` begins the message, such as "The inbound rules of sg-1".
 */
export function changedSinceOpenedError(
  subject: string,
  change: 'changed' | 'was removed' | 'was replaced' = 'changed',
): Error {
  return Object.assign(
    new Error(
      `${subject} ${change} since you opened this page. Nothing was saved. Open the page again to see the current state.`,
    ),
    { name: 'ChangedSinceOpened', $metadata: { httpStatusCode: HTTP_CONFLICT } },
  );
}

/** Policies often go in as text. Only a change of their content counts, not of their layout. */
function contentOf(policy: string | null): unknown {
  if (policy === null) return null;
  try {
    return JSON.parse(policy);
  } catch {
    return policy;
  }
}

/** Without the fields that are undefined, which a request leaves out. */
function asSent(state: unknown): unknown {
  return state === undefined ? undefined : JSON.parse(JSON.stringify(state));
}

/**
 * For a setting that AWS replaces as a whole. The page sends the state that it was opened with, as
 * its GET route answered it, and `current` is the same part of a fresh read. A save from an older
 * state is refused. Without `loaded` nothing is compared, so other clients of the API can save.
 */
export function assertLoadedState(subject: string, loaded: unknown, current: unknown): void {
  if (loaded === undefined || isDeepStrictEqual(asSent(loaded), asSent(current))) return;
  throw changedSinceOpenedError(subject);
}

/** The same for the text of a policy, null for no policy. */
export function assertLoadedPolicy(
  subject: string,
  loaded: string | null | undefined,
  current: string | null,
): void {
  if (loaded === undefined) return;
  assertLoadedState(subject, contentOf(loaded), contentOf(current));
}

/**
 * For a list that AWS takes only as a whole, when each entry stands for itself. This applies what
 * the user changed, the difference between the list that the page showed and the one it sends, to
 * the list as it is now, so an entry added or removed elsewhere since then stays that way.
 */
export function applyListEdit(
  current: readonly string[],
  loaded: readonly string[],
  desired: readonly string[],
): string[] {
  const removed = new Set(loaded.filter((entry) => !desired.includes(entry)));
  const added = desired.filter((entry) => !loaded.includes(entry));
  return [...new Set([...current.filter((entry) => !removed.has(entry)), ...added])];
}
