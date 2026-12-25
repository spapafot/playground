import type {
  CacheBehavior,
  CacheBehaviorPerPath,
  CacheSettingsInput,
  CachingInput,
  DistributionSummary,
  ForwardOption,
  StoredCaching,
  UpdateDistributionInput,
} from './networking-types';
import { changedFields } from '../../../utils/changed-fields';
import { reapplyEntries, reapplyFields } from '../../../utils/edited-form';
import { splitNames } from './networking-format';

/** The method sets UpdateDistribution accepts, in the console's order. */
export const ALLOWED_METHOD_OPTIONS = [
  { value: 'GET,HEAD', label: 'GET, HEAD' },
  { value: 'GET,HEAD,OPTIONS', label: 'GET, HEAD, OPTIONS' },
  {
    value: 'GET,HEAD,OPTIONS,PUT,PATCH,POST,DELETE',
    label: 'GET, HEAD, OPTIONS, PUT, PATCH, POST, DELETE',
  },
] as const;
export const CACHED_METHOD_OPTIONS = [
  { value: 'GET,HEAD', label: 'GET, HEAD' },
  { value: 'GET,HEAD,OPTIONS', label: 'GET, HEAD, OPTIONS' },
] as const;
export const FORWARD_OPTIONS: readonly { value: ForwardOption; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'allow-list', label: 'Allow list' },
  { value: 'all', label: 'All' },
];
/** HeaderEnum of the SDK: the only headers a distribution can forward. */
export const FORWARDABLE_HEADERS = [
  'Accept',
  'Accept-Charset',
  'Accept-Datetime',
  'Accept-Encoding',
  'Accept-Language',
  'Authorization',
  'CloudFront-Forwarded-Proto',
  'CloudFront-Is-Desktop-Viewer',
  'CloudFront-Is-Mobile-Viewer',
  'CloudFront-Is-SmartTV-Viewer',
  'CloudFront-Is-Tablet-Viewer',
  'CloudFront-Viewer-Country',
  'Host',
  'Origin',
  'Referer',
] as const;

const ONE_DAY_SECONDS = 86_400;
const ONE_YEAR_SECONDS = 31_536_000;
const MAX_TTL_SECONDS = 3_153_600_000;
const MAX_CACHE_PATH_LENGTH = 1024;
const DIGITS_PATTERN = /^\d+$/;

/** The form's text fields; numbers stay text until the form is checked. */
export interface CacheSettingsDraft {
  defaultTtl: string;
  minimumTtl: string;
  maximumTtl: string;
  allowedMethods: string;
  cachedMethods: string;
  cookies: ForwardOption;
  /** Comma- or space-separated names. */
  cookieNames: string;
  headers: ForwardOption;
  headerNames: string[];
  forwardQueryStrings: boolean;
  /** Comma- or space-separated names; empty forwards every query string. */
  queryStringNames: string;
}

export interface CachingDraft {
  behavior: CacheBehavior;
  settings: CacheSettingsDraft;
  perPath: CacheBehaviorPerPath[];
}

/** The caching form of a distribution, with the stored settings that it was filled from. */
export interface CachingValues extends CachingDraft {
  stored: StoredCaching;
}

export type CachingPresetId = 'cache-everything' | 'cache-nothing' | 'dynamic-content';

export interface CachingPreset {
  id: CachingPresetId;
  label: string;
  description: string;
  draft: () => CachingDraft;
}

export interface CachingDraftErrors {
  defaultTtl: string | null;
  minimumTtl: string | null;
  maximumTtl: string | null;
  cookieNames: string | null;
  headerNames: string | null;
  /** One entry per per-path row. */
  perPath: (string | null)[];
}

/** The console's defaults: one day by default, nothing below 0, at most one year. */
export function defaultCacheSettings(): CacheSettingsDraft {
  return {
    defaultTtl: String(ONE_DAY_SECONDS),
    minimumTtl: '0',
    maximumTtl: String(ONE_YEAR_SECONDS),
    allowedMethods: 'GET,HEAD',
    cachedMethods: 'GET,HEAD',
    cookies: 'none',
    cookieNames: '',
    headers: 'none',
    headerNames: [],
    forwardQueryStrings: false,
    queryStringNames: '',
  };
}

// Built without a capture: the presets are Playground's mapping of the console's choices
export const CACHING_PRESETS: readonly CachingPreset[] = [
  {
    id: 'cache-everything',
    label: 'Cache everything',
    description:
      'Best for static content. The distribution caches every file your origin serves, for one day by default.',
    draft: () => ({ behavior: 'cache', settings: defaultCacheSettings(), perPath: [] }),
  },
  {
    id: 'cache-nothing',
    label: 'Cache nothing',
    description:
      'Every request goes to your origin. Add paths below to cache only some files or folders.',
    draft: () => ({ behavior: 'dont-cache', settings: defaultCacheSettings(), perPath: [] }),
  },
  {
    id: 'dynamic-content',
    label: 'Best for dynamic content',
    description:
      'Caches only what your origin marks as cacheable, forwards cookies and query strings, and allows every HTTP method.',
    draft: () => ({
      behavior: 'cache',
      settings: {
        ...defaultCacheSettings(),
        defaultTtl: '0',
        allowedMethods: 'GET,HEAD,OPTIONS,PUT,PATCH,POST,DELETE',
        cookies: 'all',
        forwardQueryStrings: true,
      },
      perPath: [],
    }),
  },
];

export function presetDraft(presetId: CachingPresetId): CachingDraft {
  const preset = CACHING_PRESETS.find((candidate) => candidate.id === presetId);
  return preset
    ? preset.draft()
    : { behavior: 'cache', settings: defaultCacheSettings(), perPath: [] };
}

function textOf(value: number | null | undefined, fallback: string): string {
  return value === null || value === undefined ? fallback : String(value);
}

/** The form state of a distribution's caching; settings it does not have get the defaults. */
export function toCachingDraft(distribution: DistributionSummary): CachingDraft {
  const defaults = defaultCacheSettings();
  const settings = distribution.cacheBehaviorSettings;
  return {
    behavior: distribution.defaultCacheBehavior?.behavior ?? 'cache',
    settings: settings
      ? {
          defaultTtl: textOf(settings.defaultTTL, defaults.defaultTtl),
          minimumTtl: textOf(settings.minimumTTL, defaults.minimumTtl),
          maximumTtl: textOf(settings.maximumTTL, defaults.maximumTtl),
          allowedMethods: settings.allowedHTTPMethods ?? defaults.allowedMethods,
          cachedMethods: settings.cachedHTTPMethods ?? defaults.cachedMethods,
          cookies: settings.forwardedCookies?.option ?? 'none',
          cookieNames: (settings.forwardedCookies?.cookiesAllowList ?? []).join(', '),
          headers: settings.forwardedHeaders?.option ?? 'none',
          headerNames: settings.forwardedHeaders?.headersAllowList ?? [],
          forwardQueryStrings: settings.forwardedQueryStrings?.option ?? false,
          queryStringNames: (settings.forwardedQueryStrings?.queryStringsAllowList ?? []).join(
            ', ',
          ),
        }
      : defaults,
    perPath: distribution.cacheBehaviors.map((behavior) => ({ ...behavior })),
  };
}

export function toCachingValues(distribution: DistributionSummary): CachingValues {
  const { defaultCacheBehavior, cacheBehaviorSettings, cacheBehaviors } = distribution;
  return {
    ...toCachingDraft(distribution),
    stored: { defaultCacheBehavior, cacheBehaviorSettings, cacheBehaviors },
  };
}

/** The fields that must fit each other or show the parts of one setting. */
const SETTING_GROUPS = [
  ['minimumTtl', 'defaultTtl', 'maximumTtl'],
  ['cookies', 'cookieNames'],
  ['headers', 'headerNames'],
  ['forwardQueryStrings', 'queryStringNames'],
  // Only a method that is allowed can be cached
  ['allowedMethods', 'cachedMethods'],
] as const satisfies readonly (readonly (keyof CacheSettingsDraft)[])[];

/** The new stored caching with what the user changed between `opened` and `current`. */
export function reapplyCaching(
  opened: CachingValues,
  current: CachingValues,
  reopened: CachingValues,
): CachingValues {
  return {
    // The overrides say what differs from the default behavior
    ...reapplyFields(opened, current, reopened, [['behavior', 'perPath']]),
    settings: reapplyFields(opened.settings, current.settings, reopened.settings, SETTING_GROUPS),
    perPath: reapplyEntries(opened.perPath, current.perPath, reopened.perPath, ({ path }) =>
      path.trim(),
    ),
  };
}

function ttlError(text: string): string | null {
  const trimmed = text.trim();
  if (!DIGITS_PATTERN.test(trimmed) || Number(trimmed) > MAX_TTL_SECONDS) {
    return 'Enter a whole number of seconds, 0 or more.';
  }
  return null;
}

function perPathError(
  row: CacheBehaviorPerPath,
  rows: readonly CacheBehaviorPerPath[],
): string | null {
  const path = row.path.trim();
  if (!path) return 'Enter a path, such as images/* or *.css.';
  if (/\s/.test(path)) return 'Use a path without spaces.';
  if (path.length > MAX_CACHE_PATH_LENGTH)
    return `Use at most ${MAX_CACHE_PATH_LENGTH} characters.`;
  if (rows.filter((other) => other.path.trim() === path).length > 1) {
    return 'Each path can have one behavior.';
  }
  return null;
}

export function cachingDraftErrors(draft: CachingDraft): CachingDraftErrors {
  const { settings } = draft;
  const errors: CachingDraftErrors = {
    defaultTtl: ttlError(settings.defaultTtl),
    minimumTtl: ttlError(settings.minimumTtl),
    maximumTtl: ttlError(settings.maximumTtl),
    cookieNames:
      settings.cookies === 'allow-list' && splitNames(settings.cookieNames).length === 0
        ? 'Enter at least one cookie name.'
        : null,
    headerNames:
      settings.headers === 'allow-list' && settings.headerNames.length === 0
        ? 'Choose at least one header.'
        : null,
    perPath: draft.perPath.map((row) => perPathError(row, draft.perPath)),
  };
  if (!errors.minimumTtl && !errors.defaultTtl) {
    if (Number(settings.defaultTtl) < Number(settings.minimumTtl)) {
      errors.defaultTtl = 'The default TTL must be at least the minimum TTL.';
    }
  }
  if (!errors.defaultTtl && !errors.maximumTtl) {
    if (Number(settings.maximumTtl) < Number(settings.defaultTtl)) {
      errors.maximumTtl = 'The maximum TTL must be at least the default TTL.';
    }
  }
  return errors;
}

/** The errors of what the user changed: the distribution works with the settings that it has. */
export function cachingChangeErrors(
  opened: CachingValues,
  current: CachingValues,
): CachingDraftErrors {
  const errors = cachingDraftErrors(current);
  const changes = changedFields(opened.settings, current.settings);
  const [ttls, cookies, headers] = SETTING_GROUPS;
  const isTtlChange = ttls.some((field) => field in changes);
  return {
    defaultTtl: isTtlChange ? errors.defaultTtl : null,
    minimumTtl: isTtlChange ? errors.minimumTtl : null,
    maximumTtl: isTtlChange ? errors.maximumTtl : null,
    cookieNames: cookies.some((field) => field in changes) ? errors.cookieNames : null,
    headerNames: headers.some((field) => field in changes) ? errors.headerNames : null,
    perPath: 'perPath' in changedFields(opened, current) ? errors.perPath : [],
  };
}

export function hasCachingErrors(errors: CachingDraftErrors): boolean {
  return (
    Boolean(
      errors.defaultTtl ||
      errors.minimumTtl ||
      errors.maximumTtl ||
      errors.cookieNames ||
      errors.headerNames,
    ) || errors.perPath.some(Boolean)
  );
}

function toSettingsInput(settings: CacheSettingsDraft): CacheSettingsInput {
  return {
    defaultTTL: Number(settings.defaultTtl.trim()),
    minimumTTL: Number(settings.minimumTtl.trim()),
    maximumTTL: Number(settings.maximumTtl.trim()),
    allowedHTTPMethods: settings.allowedMethods,
    cachedHTTPMethods: settings.cachedMethods,
    forwardedCookies: {
      option: settings.cookies,
      cookiesAllowList: settings.cookies === 'allow-list' ? splitNames(settings.cookieNames) : [],
    },
    forwardedHeaders: {
      option: settings.headers,
      headersAllowList: settings.headers === 'allow-list' ? settings.headerNames : [],
    },
    forwardedQueryStrings: {
      option: settings.forwardQueryStrings,
      queryStringsAllowList: settings.forwardQueryStrings
        ? splitNames(settings.queryStringNames)
        : [],
    },
  };
}

/**
 * What a create takes. The settings are always sent in full, as per-path "cache" overrides use
 * them even when the default behavior caches nothing.
 */
export function toCachingInput(draft: CachingDraft): CachingInput {
  return {
    defaultCacheBehavior: { behavior: draft.behavior },
    cacheBehaviorSettings: toSettingsInput(draft.settings),
    cacheBehaviors: draft.perPath.map((row) => ({ path: row.path.trim(), behavior: row.behavior })),
  };
}

/** What an update sends: the parts that the user changed, with the stored ones they replace. */
export function toCachingUpdate(
  opened: CachingValues,
  current: CachingValues,
): UpdateDistributionInput {
  const openedInput = toCachingInput(opened);
  const input = toCachingInput(current);
  const { cacheBehaviorSettings: settings, ...changes } = changedFields(openedInput, input);
  const { stored } = opened;
  const update: UpdateDistributionInput = { ...changes };
  if (settings) {
    // A distribution without settings stores all that the form shows, not only the changed one
    update.cacheBehaviorSettings = stored.cacheBehaviorSettings
      ? changedFields(toSettingsInput(opened.settings), settings)
      : settings;
  }
  return Object.keys(update).length > 0 ? { ...update, loaded: stored } : {};
}

function forwardingText(option: ForwardOption, names: readonly string[]): string {
  const label = FORWARD_OPTIONS.find(({ value }) => value === option)?.label ?? option;
  return option === 'allow-list' ? `${label} (${names.join(', ')})` : label;
}

/** The stored caching that `update` replaces, such as "Maximum TTL (seconds): 600". */
export function replacedCaching(
  { settings, stored }: CachingValues,
  update: UpdateDistributionInput,
): string[] {
  const changes = stored.cacheBehaviorSettings ? (update.cacheBehaviorSettings ?? {}) : {};
  const queryStrings = splitNames(settings.queryStringNames).join(', ') || 'all';
  const replaced: [change: unknown, label: string, value: string][] = [
    [
      update.defaultCacheBehavior,
      'Default behavior',
      formatCacheBehavior(stored.defaultCacheBehavior?.behavior),
    ],
    [
      update.cacheBehaviors,
      'Directory and file overrides',
      stored.cacheBehaviors
        .map(({ path, behavior }) => `${path} (${formatPathBehavior(behavior)})`)
        .join(', ') || 'none',
    ],
    [changes.defaultTTL, 'Default TTL (seconds)', settings.defaultTtl],
    [changes.minimumTTL, 'Minimum TTL (seconds)', settings.minimumTtl],
    [changes.maximumTTL, 'Maximum TTL (seconds)', settings.maximumTtl],
    [changes.allowedHTTPMethods, 'Allowed HTTP methods', settings.allowedMethods],
    [changes.cachedHTTPMethods, 'Cached HTTP methods', settings.cachedMethods],
    [
      changes.forwardedCookies,
      'Forward cookies',
      forwardingText(settings.cookies, splitNames(settings.cookieNames)),
    ],
    [
      changes.forwardedHeaders,
      'Forward headers',
      forwardingText(settings.headers, settings.headerNames),
    ],
    [
      changes.forwardedQueryStrings,
      'Query strings',
      settings.forwardQueryStrings ? `forwarded (${queryStrings})` : 'not forwarded',
    ],
  ];
  return replaced
    .filter(([change]) => change !== undefined)
    .map(([, label, value]) => `${label}: ${value}`);
}

/** "Cache everything" / "Cache nothing", as the tabs show the default behavior. */
export function formatCacheBehavior(behavior: string | null | undefined): string {
  if (behavior === 'cache') return 'Cache everything';
  if (behavior === 'dont-cache') return 'Cache nothing';
  return behavior ?? '-';
}

/** "Cache" / "Don't cache" for one path. */
export function formatPathBehavior(behavior: string): string {
  return behavior === 'dont-cache' ? "Don't cache" : 'Cache';
}
