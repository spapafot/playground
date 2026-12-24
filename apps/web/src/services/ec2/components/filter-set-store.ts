import type { PropertyFilterQuery } from '@cloudscape-design/collection-hooks';
import { useSyncExternalStore } from 'react';

export interface FilterSet {
  name: string;
  query: PropertyFilterQuery;
}

const NO_FILTER_SETS: readonly FilterSet[] = [];
const listeners = new Set<() => void>();
/** The parsed sets by storage key; the same array while the stored text is unchanged. */
const snapshots = new Map<string, { raw: string | null; filterSets: readonly FilterSet[] }>();

function isFilterSet(value: unknown): value is FilterSet {
  if (typeof value !== 'object' || value === null) return false;
  const { name, query } = value as Partial<FilterSet>;
  return (
    typeof name === 'string' &&
    typeof query === 'object' &&
    query !== null &&
    Array.isArray(query.tokens) &&
    (query.operation === 'and' || query.operation === 'or')
  );
}

function parse(raw: string | null): readonly FilterSet[] {
  if (!raw) return NO_FILTER_SETS;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isFilterSet) : NO_FILTER_SETS;
  } catch {
    return NO_FILTER_SETS;
  }
}

function read(storageKey: string): readonly FilterSet[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(storageKey);
  } catch {
    // Storage can be disabled; the list works without filter sets
  }
  const known = snapshots.get(storageKey);
  if (known && known.raw === raw) return known.filterSets;
  const filterSets = parse(raw);
  snapshots.set(storageKey, { raw, filterSets });
  return filterSets;
}

/** Whether the sets were stored: storage can be disabled or full. */
function write(storageKey: string, filterSets: readonly FilterSet[]): boolean {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(filterSets));
  } catch {
    return false;
  }
  listeners.forEach((listener) => listener());
  return true;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab changing the filter sets
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** Adds the set, or replaces the one with the same name. */
export function saveFilterSet(storageKey: string, filterSet: FilterSet): boolean {
  const others = read(storageKey).filter((item) => item.name !== filterSet.name);
  return write(
    storageKey,
    [...others, filterSet].sort((a, b) => a.name.localeCompare(b.name)),
  );
}

export function deleteFilterSet(storageKey: string, name: string): boolean {
  return write(
    storageKey,
    read(storageKey).filter((item) => item.name !== name),
  );
}

/** The filter sets kept in this browser under the key, by name. */
export function useStoredFilterSets(storageKey: string): readonly FilterSet[] {
  return useSyncExternalStore(
    subscribe,
    () => read(storageKey),
    () => NO_FILTER_SETS,
  );
}
