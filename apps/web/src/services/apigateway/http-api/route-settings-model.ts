import type {
  HttpRouteSettings,
  HttpRouteSettingsEntry,
  HttpStage,
  RouteSettingsInput,
} from '../apigateway-types';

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

const NO_SETTINGS: HttpRouteSettings = {
  throttlingBurstLimit: null,
  throttlingRateLimit: null,
  detailedMetricsEnabled: false,
};

/** The settings of a route, or the default ones of the stage without a route key. */
export function findRouteSettings(
  stage: HttpStage | undefined,
  routeKey: string | undefined,
): HttpRouteSettings {
  if (routeKey === undefined) return stage?.defaultRouteSettings ?? NO_SETTINGS;
  return stage?.routeSettings.find((entry) => entry.routeKey === routeKey) ?? NO_SETTINGS;
}

export function isThrottlingOn(settings: HttpRouteSettings): boolean {
  return settings.throttlingBurstLimit !== null || settings.throttlingRateLimit !== null;
}

export interface ThrottlingFormValues {
  isEnabled: boolean;
  burstLimit: string;
  rateLimit: string;
}

export function toThrottlingValues(settings: HttpRouteSettings): ThrottlingFormValues {
  return {
    isEnabled: isThrottlingOn(settings),
    burstLimit: String(settings.throttlingBurstLimit ?? ''),
    rateLimit: String(settings.throttlingRateLimit ?? ''),
  };
}

/** Only the limits that differ, null to turn throttling off, or undefined for no change. */
export function throttlingChanges(
  stored: HttpRouteSettings,
  values: ThrottlingFormValues,
): RouteSettingsInput['throttling'] {
  if (!values.isEnabled) return isThrottlingOn(stored) ? null : undefined;
  const current = toThrottlingValues(stored);
  const changes = {
    ...(values.burstLimit !== current.burstLimit && { burstLimit: Number(values.burstLimit) }),
    ...(values.rateLimit !== current.rateLimit && { rateLimit: Number(values.rateLimit) }),
  };
  return Object.keys(changes).length > 0 ? changes : undefined;
}

export interface ThrottlingFormErrors {
  burstLimit?: string;
  rateLimit?: string;
}

/**
 * Turning throttling on takes both limits. A stage can also have one limit alone, set with the CLI:
 * the other one may then stay empty.
 */
export function validateThrottling(
  stored: HttpRouteSettings,
  { isEnabled, burstLimit, rateLimit }: ThrottlingFormValues,
): ThrottlingFormErrors {
  const errors: ThrottlingFormErrors = {};
  if (!isEnabled) return errors;
  const isAccepted = (text: string, storedLimit: number | null, isValid: boolean) =>
    text.trim() === '' ? isThrottlingOn(stored) && storedLimit === null : isValid;
  const burst = Number(burstLimit);
  const rate = Number(rateLimit);
  if (!isAccepted(burstLimit, stored.throttlingBurstLimit, Number.isInteger(burst) && burst >= 0)) {
    errors.burstLimit = 'Enter a whole number of requests, 0 or more.';
  }
  if (!isAccepted(rateLimit, stored.throttlingRateLimit, Number.isFinite(rate) && rate >= 0)) {
    errors.rateLimit = 'Enter a number of requests per second, 0 or more.';
  }
  return errors;
}
