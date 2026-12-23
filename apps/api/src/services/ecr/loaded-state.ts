import { isDeepStrictEqual } from 'node:util';

const HTTP_CONFLICT = 409;

/**
 * ECR stores the replication rules, the scanning configuration, each policy and each creation
 * template as one document, which a save replaces. A page built its save from the state it loaded, so it sends that state
 * too: when the setting is another one by now, the save would delete what was added elsewhere, and
 * it is refused.
 */
export function requireLoadedState(setting: string, loaded: unknown, current: unknown): void {
  if (isDeepStrictEqual(loaded, current)) return;
  throw Object.assign(new Error(`${setting} changed since you opened this page.`), {
    name: 'ChangedSinceLoadedException',
    $metadata: { httpStatusCode: HTTP_CONFLICT },
  });
}

/** The policy without its formatting, so that only a change of content counts as one. */
function contentOf(policy: string | null): unknown {
  return policy === null ? null : JSON.parse(policy);
}

/** For a policy text, null for no policy. */
export function requireLoadedPolicy(
  setting: string,
  loaded: string | null,
  current: string | null,
): void {
  requireLoadedState(setting, contentOf(loaded), contentOf(current));
}
