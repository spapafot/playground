import { useSyncExternalStore } from 'react';

export const FAVORITE_TABLES_STORAGE_KEY = 'playground.dynamodb.favoriteTables';

const listeners = new Set<() => void>();
const NO_FAVORITES: readonly string[] = [];
let cachedText: string | null = null;
let cachedFavorites: readonly string[] = NO_FAVORITES;

/** Anything other than a JSON array of strings, or storage that can't be read, means none. */
function readFavorites(): readonly string[] {
  let text: string | null;
  try {
    text = window.localStorage.getItem(FAVORITE_TABLES_STORAGE_KEY);
  } catch {
    return NO_FAVORITES;
  }
  if (text === cachedText) {
    return cachedFavorites;
  }
  cachedText = text;
  try {
    const parsed: unknown = text ? JSON.parse(text) : [];
    cachedFavorites = Array.isArray(parsed)
      ? parsed.filter((name): name is string => typeof name === 'string')
      : NO_FAVORITES;
  } catch {
    cachedFavorites = NO_FAVORITES;
  }
  return cachedFavorites;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Other tabs change the stars through the storage event
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export function toggleFavoriteTable(tableName: string): void {
  const favorites = readFavorites();
  const next = favorites.includes(tableName)
    ? favorites.filter((name) => name !== tableName)
    : [...favorites, tableName];
  try {
    window.localStorage.setItem(FAVORITE_TABLES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage may be full or turned off; the star then stays as it was
    return;
  }
  listeners.forEach((listener) => listener());
}

/** The names of the tables starred in this browser. */
export function useFavoriteTables(): readonly string[] {
  return useSyncExternalStore(subscribe, readFavorites, () => NO_FAVORITES);
}
