import { SERVICE_CATEGORIES, type ServiceCategory } from '../services/categories';
import { serviceRegistry } from '../services/registry';
import type { ServiceDefinition } from '../services/types';

/** Only categories with at least one service, so menus never offer an empty list. */
export const REGISTERED_CATEGORIES: readonly ServiceCategory[] = SERVICE_CATEGORIES.filter(
  (category) => serviceRegistry.some((service) => service.category === category),
);

export function findServicesInCategory(category: ServiceCategory): ServiceDefinition[] {
  return serviceRegistry.filter((service) => service.category === category);
}
