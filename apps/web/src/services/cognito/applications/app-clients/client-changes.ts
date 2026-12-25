import { changedFields } from '../../../../utils/changed-fields';
import type {
  AppClientChanges,
  AppClientDetail,
  AppClientSettings,
  LoadedClientSettings,
  TokenValidities,
} from '../applications-types';

const LIST_SETTINGS = [
  'explicitAuthFlows',
  'callbackUrls',
  'logoutUrls',
  'supportedIdentityProviders',
  'readAttributes',
  'writeAttributes',
] as const satisfies readonly (keyof LoadedClientSettings)[];

const OAUTH_SETTINGS = ['allowedOAuthFlows', 'allowedOAuthScopes'] as const;
const TOKENS = ['refreshToken', 'accessToken', 'idToken'] as const;

/** Cognito keeps these lists in an order of its own. */
function hasSameEntries(first: readonly string[] = [], second: readonly string[] = []): boolean {
  return first.length === second.length && first.every((entry) => second.includes(entry));
}

/**
 * The grant types and the scopes are one unit: a change of either goes out with both as they were,
 * and what differs from them is what the form shows.
 */
function toOAuthChanges(
  opened: AppClientSettings,
  edited: AppClientSettings,
  current: AppClientDetail,
): AppClientChanges {
  if (OAUTH_SETTINGS.every((name) => hasSameEntries(opened[name], edited[name]))) return {};
  const changed = OAUTH_SETTINGS.filter((name) => !hasSameEntries(current[name], edited[name]));
  if (changed.length === 0) return {};
  return {
    ...Object.fromEntries(changed.map((name) => [name, edited[name]])),
    loaded: {
      allowedOAuthFlows: current.allowedOAuthFlows,
      allowedOAuthScopes: current.allowedOAuthScopes,
    },
  };
}

/** A token's number means nothing without its unit, so each token is one unit. */
function toTokenChanges(
  opened: Partial<TokenValidities> = {},
  edited: Partial<TokenValidities> = {},
  current: TokenValidities,
): AppClientChanges {
  const tokenValidity = changedFields(opened, edited);
  const tokens = TOKENS.filter((token) => tokenValidity[token]);
  if (tokens.length === 0) return {};
  return {
    tokenValidity,
    loaded: {
      tokenValidity: Object.fromEntries(tokens.map((token) => [token, current[token]])),
    },
  };
}

/** A changed list goes with the one that the form was opened with. */
function toListChanges(opened: AppClientSettings, edited: AppClientSettings): AppClientChanges {
  const changed = LIST_SETTINGS.filter((name) => !hasSameEntries(opened[name], edited[name]));
  return {
    ...Object.fromEntries(changed.map((name) => [name, edited[name]])),
    loaded: Object.fromEntries(changed.map((name) => [name, opened[name]])),
  };
}

function plainSettings(settings: AppClientSettings): AppClientSettings {
  const { clientName, authSessionValidityMinutes, enableTokenRevocation } = settings;
  const { preventUserExistenceErrors } = settings;
  return {
    clientName,
    authSessionValidityMinutes,
    enableTokenRevocation,
    preventUserExistenceErrors,
  };
}

/**
 * What the user changed in the settings of a form, or undefined for no change. The API keeps what
 * was added to a list elsewhere, and refuses OAuth settings and token durations that are no longer
 * the ones of `current`, the client as the form knows it.
 */
export function toClientChanges(
  opened: AppClientSettings,
  edited: AppClientSettings,
  current: AppClientDetail,
): AppClientChanges | undefined {
  const parts: AppClientChanges[] = [
    changedFields(plainSettings(opened), plainSettings(edited)),
    toListChanges(opened, edited),
    toOAuthChanges(opened, edited, current),
    toTokenChanges(opened.tokenValidity, edited.tokenValidity, current.tokenValidity),
  ];
  const loaded: LoadedClientSettings = Object.assign({}, ...parts.map((part) => part.loaded));
  const changes: AppClientChanges = Object.assign({}, ...parts);
  delete changes.loaded;
  if (Object.keys(changes).length === 0) return undefined;
  return Object.keys(loaded).length === 0 ? changes : { ...changes, loaded };
}
