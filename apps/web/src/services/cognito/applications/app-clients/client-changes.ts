import { changedFields } from '../../../../utils/changed-fields';
import type { AppClientChanges, AppClientLists, AppClientSettings } from '../applications-types';

const LIST_SETTINGS = [
  'explicitAuthFlows',
  'callbackUrls',
  'logoutUrls',
  'supportedIdentityProviders',
  'allowedOAuthFlows',
  'allowedOAuthScopes',
  'readAttributes',
  'writeAttributes',
] as const satisfies readonly (keyof AppClientLists)[];

/** Cognito keeps these lists in an order of its own. */
function hasSameEntries(first: readonly string[] = [], second: readonly string[] = []): boolean {
  return first.length === second.length && first.every((entry) => second.includes(entry));
}

/**
 * What the user changed in the settings of a form, or undefined for no change. A changed list goes
 * with the one that the form was opened with, so the API keeps what was added elsewhere meanwhile.
 */
export function toClientChanges(
  opened: AppClientSettings,
  edited: AppClientSettings,
): AppClientChanges | undefined {
  const { tokenValidity, ...changedSettings } = changedFields(opened, edited);
  const changes: AppClientChanges = changedSettings;
  const loaded: AppClientLists = {};
  for (const name of LIST_SETTINGS) {
    if (hasSameEntries(opened[name], edited[name])) delete changes[name];
    else loaded[name] = opened[name];
  }
  if (tokenValidity) {
    changes.tokenValidity = changedFields(opened.tokenValidity ?? {}, tokenValidity);
  }
  if (Object.keys(changes).length === 0) return undefined;
  return Object.keys(loaded).length === 0 ? changes : { ...changes, loaded };
}
