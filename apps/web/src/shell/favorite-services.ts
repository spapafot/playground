import { readStoredServiceIds, storeServiceIds } from './stored-service-ids';

const STORAGE_KEY = 'playground.favoriteServices';

/** Returns the ids of the starred services in the order in which they were starred. */
export function readFavoriteServiceIds(): string[] {
  return readStoredServiceIds(STORAGE_KEY);
}

/**
 * Stars a service or takes its star away, and returns the new list. It starts from the stored
 * list, so a star that another tab set in the meantime stays.
 */
export function setFavoriteService(serviceId: string, isFavorite: boolean): string[] {
  const otherServiceIds = readFavoriteServiceIds().filter((id) => id !== serviceId);
  const serviceIds = isFavorite ? [...otherServiceIds, serviceId] : otherServiceIds;
  storeServiceIds(STORAGE_KEY, serviceIds);
  return serviceIds;
}
