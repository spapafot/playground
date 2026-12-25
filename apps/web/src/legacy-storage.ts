const LEGACY_PREFIX = 'localcloud.';
const CURRENT_PREFIX = 'playground.';

/**
 * Moves the browser data saved under the key names of the console's old name to the Playground
 * names, so the renamed console keeps its layout, recent services and saved inputs. A value
 * already saved under the new name wins. Can go once no copy of the old keys is left (for
 * example at 2.0). The old prefix must stay spelled out here and in the test.
 */
export function migrateLegacyStorageKeys(): void {
  try {
    // Inside the try: when the browser blocks site data, reading this property throws already
    const storage = window.localStorage;
    // Collect first: removing keys while walking the storage shifts the indexes
    const legacyKeys: string[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key?.startsWith(LEGACY_PREFIX)) legacyKeys.push(key);
    }

    for (const legacyKey of legacyKeys) {
      const currentKey = CURRENT_PREFIX + legacyKey.slice(LEGACY_PREFIX.length);
      const value = storage.getItem(legacyKey);
      if (value !== null && storage.getItem(currentKey) === null) {
        storage.setItem(currentKey, value);
      }
      storage.removeItem(legacyKey);
    }
  } catch {
    // Storage can be disabled or full; the console works without the old values.
  }
}
