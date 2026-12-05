import type { HttpRouteSettingsEntry } from '../apigateway-types';

export const NOT_CONFIGURED = 'Not configured';
const ROUTE_KEY_SEPARATOR = ' ';

export interface RouteSettingsNode {
  /** The path for a group, the route key for a route. */
  id: string;
  label: string;
  /** Set on routes, which are the selectable leaves. */
  routeKey?: string;
  children?: RouteSettingsNode[];
}

/**
 * Groups the routes that have their own settings by path, with one leaf per method, as the
 * console's route trees do. Routes without a method ($default) are leaves of their own.
 */
export function buildRouteSettingsTree(
  entries: readonly HttpRouteSettingsEntry[],
  filteringText: string,
): RouteSettingsNode[] {
  const query = filteringText.trim().toLowerCase();
  const groups = new Map<string, RouteSettingsNode>();
  const nodes: RouteSettingsNode[] = [];
  for (const { routeKey } of entries) {
    if (!routeKey.toLowerCase().includes(query)) continue;
    const separatorIndex = routeKey.indexOf(ROUTE_KEY_SEPARATOR);
    if (separatorIndex === -1) {
      nodes.push({ id: routeKey, label: routeKey, routeKey });
      continue;
    }
    const method = routeKey.slice(0, separatorIndex);
    const path = routeKey.slice(separatorIndex + 1);
    let group = groups.get(path);
    if (!group) {
      group = { id: path, label: path, children: [] };
      groups.set(path, group);
      nodes.push(group);
    }
    group.children?.push({ id: routeKey, label: method, routeKey });
  }
  // Code point order keeps the catch-all $default route first, ahead of the paths
  return nodes.sort((first, second) => (first.label < second.label ? -1 : 1));
}

export function formatLimit(limit: number | null): string {
  return limit === null ? NOT_CONFIGURED : String(limit);
}

export interface ThrottlingFormErrors {
  burstLimit?: string;
  rateLimit?: string;
}

export function validateThrottling(burstLimit: string, rateLimit: string): ThrottlingFormErrors {
  const errors: ThrottlingFormErrors = {};
  const burst = Number(burstLimit);
  if (burstLimit.trim() === '' || !Number.isInteger(burst) || burst < 0) {
    errors.burstLimit = 'Enter a whole number of requests, 0 or more.';
  }
  const rate = Number(rateLimit);
  if (rateLimit.trim() === '' || !Number.isFinite(rate) || rate < 0) {
    errors.rateLimit = 'Enter a number of requests per second, 0 or more.';
  }
  return errors;
}
