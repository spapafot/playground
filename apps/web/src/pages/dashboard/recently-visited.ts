import { readStoredServiceIds, storeServiceIds } from '../../shell/stored-service-ids';

const STORAGE_KEY = 'playground.recentlyVisitedServices';
/** The Services menu lists this many. The Console Home widget has room for fewer. */
const MAX_RECENT_SERVICES = 15;

/** Returns service ids, most recent first. */
export function readRecentlyVisitedServiceIds(): string[] {
  return readStoredServiceIds(STORAGE_KEY);
}

export function recordServiceVisit(serviceId: string): void {
  const otherServiceIds = readRecentlyVisitedServiceIds().filter((id) => id !== serviceId);
  storeServiceIds(STORAGE_KEY, [serviceId, ...otherServiceIds].slice(0, MAX_RECENT_SERVICES));
}
