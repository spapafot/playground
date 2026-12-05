const STORAGE_KEY = 'playground.recentlyVisitedServices';
const MAX_RECENT_SERVICES = 8;

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

/** Returns service ids, most recent first. Storage can be blocked or hold stale data. */
export function readRecentlyVisitedServiceIds(): string[] {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    return isStringArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordServiceVisit(serviceId: string): void {
  const otherServiceIds = readRecentlyVisitedServiceIds().filter((id) => id !== serviceId);
  const serviceIds = [serviceId, ...otherServiceIds].slice(0, MAX_RECENT_SERVICES);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serviceIds));
  } catch {
    // Recently visited is a convenience; the console works without storage.
  }
}
