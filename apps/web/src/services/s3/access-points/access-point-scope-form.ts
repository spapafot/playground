import type { AccessPointScope, ScopePermission } from './access-points-types';

/** S3 counts the characters of all prefixes of one scope together. */
export const MAX_SCOPE_PREFIX_CHARACTERS = 512;

export interface ScopeDraft {
  isLimited: boolean;
  prefixes: string[];
  permissions: ScopePermission[];
}

export const OPEN_SCOPE_DRAFT: ScopeDraft = { isLimited: false, prefixes: [], permissions: [] };

export function toScopeDraft(scope: AccessPointScope | null): ScopeDraft {
  if (!scope || (scope.prefixes.length === 0 && scope.permissions.length === 0)) {
    return OPEN_SCOPE_DRAFT;
  }
  return { isLimited: true, prefixes: scope.prefixes, permissions: scope.permissions };
}

/** What the API stores; an open draft sends empty lists, which removes the scope. */
export function toScope(draft: ScopeDraft): AccessPointScope {
  if (!draft.isLimited) return { prefixes: [], permissions: [] };
  return {
    prefixes: draft.prefixes.map((prefix) => prefix.trim()),
    permissions: draft.permissions,
  };
}

export function prefixCharactersLeft(prefixes: string[]): number {
  return MAX_SCOPE_PREFIX_CHARACTERS - prefixes.join('').length;
}

/** The reason the draft can't be saved, or undefined. */
export function scopeDraftError(draft: ScopeDraft): string | undefined {
  if (!draft.isLimited) return undefined;
  if (draft.prefixes.length === 0 && draft.permissions.length === 0) {
    return 'Add a prefix or choose a permission, or apply access to the entire bucket.';
  }
  if (draft.prefixes.some((prefix) => !prefix.trim())) return 'Enter a prefix or remove it.';
  if (prefixCharactersLeft(draft.prefixes) < 0) {
    return `All prefixes together can have at most ${MAX_SCOPE_PREFIX_CHARACTERS} characters.`;
  }
  return undefined;
}
