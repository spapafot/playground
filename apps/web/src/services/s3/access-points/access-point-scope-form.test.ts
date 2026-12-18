import { describe, expect, it } from 'vitest';

import { scopeDraftError, toScope, toScopeDraft } from './access-point-scope-form';

describe('access point scope form', () => {
  it('should open an empty scope as access to the entire bucket', () => {
    expect(toScopeDraft({ prefixes: [], permissions: [] }).isLimited).toBe(false);
    expect(toScopeDraft(null).isLimited).toBe(false);
  });

  it('should send empty lists for the entire bucket, whatever was typed before', () => {
    const scope = toScope({ isLimited: false, prefixes: ['a/'], permissions: ['GetObject'] });

    expect(scope).toEqual({ prefixes: [], permissions: [] });
  });

  it.each([
    [{ prefixes: [], permissions: [] }, 'Add a prefix or choose a permission'],
    [{ prefixes: [' '], permissions: [] }, 'Enter a prefix or remove it.'],
    [{ prefixes: ['a'.repeat(300), 'b'.repeat(213)], permissions: [] }, 'at most 512'],
  ])('should refuse the limited scope %j', (scope, message) => {
    expect(scopeDraftError({ isLimited: true, ...scope })).toContain(message);
  });
});
