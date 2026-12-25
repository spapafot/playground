import { changedSinceOpenedError } from '../shared/loaded-state.js';

interface CachingSettings {
  resultTtlInSeconds: number;
  hasIdentitySource: boolean;
}

function lacksCacheKey({ resultTtlInSeconds, hasIdentitySource }: CachingSettings): boolean {
  return resultTtlInSeconds > 0 && !hasIdentitySource;
}

/**
 * API Gateway caches the answers of an authorizer by its identity sources, and a form checks that
 * there is one. A save of one of the two settings can still leave a cache without a source, when
 * the other one changed since the form was opened. A stored cache without a source is left alone.
 */
export function assertCacheKey(stored: CachingSettings, changes: Partial<CachingSettings>): void {
  const wanted = {
    resultTtlInSeconds: changes.resultTtlInSeconds ?? stored.resultTtlInSeconds,
    hasIdentitySource: changes.hasIdentitySource ?? stored.hasIdentitySource,
  };
  if (!lacksCacheKey(wanted) || lacksCacheKey(stored)) return;
  throw changedSinceOpenedError(
    changes.hasIdentitySource === undefined
      ? 'The identity sources of the authorizer'
      : 'The caching of the authorizer',
  );
}
