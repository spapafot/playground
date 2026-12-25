function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

/** Reads a list of service ids, each once. Storage can be blocked or hold stale data. */
export function readStoredServiceIds(storageKey: string): string[] {
  try {
    const stored = window.localStorage.getItem(storageKey);
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    return isStringArray(parsed) ? [...new Set(parsed)] : [];
  } catch {
    return [];
  }
}

export function storeServiceIds(storageKey: string, serviceIds: readonly string[]): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(serviceIds));
  } catch {
    // Such a list is a convenience; the console works without storage.
  }
}
