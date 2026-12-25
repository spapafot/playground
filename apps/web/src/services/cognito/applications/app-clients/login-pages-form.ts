import { changedFields } from '../../../../utils/changed-fields';
import type { AppClientDetail, AppClientSettings, OAuthFlow } from '../applications-types';
import {
  OPENID_SCOPE,
  SCOPES_REQUIRING_OPENID,
  STANDARD_SCOPE_OPTIONS,
  validateAppUrl,
} from './app-client-options';

export interface LoginPagesFormState {
  callbackUrls: string[];
  logoutUrls: string[];
  identityProviders: string[];
  oauthFlows: OAuthFlow[];
  standardScopes: string[];
  /** "<resource server identifier>/<scope name>". */
  customScopes: string[];
}

export interface LoginPagesErrors {
  callbackUrls?: string;
  callbackUrlItems: (string | undefined)[];
  logoutUrlItems: (string | undefined)[];
  oauthFlows?: string;
  scopes?: string;
}

const STANDARD_SCOPES = new Set(STANDARD_SCOPE_OPTIONS.map((option) => option.value));
const USER_FLOWS: readonly OAuthFlow[] = ['code', 'implicit'];

export function loginPagesFromDetail(appClient: AppClientDetail): LoginPagesFormState {
  return {
    callbackUrls: appClient.callbackUrls,
    logoutUrls: appClient.logoutUrls,
    identityProviders: appClient.supportedIdentityProviders,
    oauthFlows: appClient.allowedOAuthFlows,
    standardScopes: appClient.allowedOAuthScopes.filter((scope) => STANDARD_SCOPES.has(scope)),
    customScopes: appClient.allowedOAuthScopes.filter((scope) => !STANDARD_SCOPES.has(scope)),
  };
}

function validateFlows(state: LoginPagesFormState, hasSecret: boolean): string | undefined {
  const usesUserFlow = state.oauthFlows.some((flow) => USER_FLOWS.includes(flow));
  const usesClientCredentials = state.oauthFlows.includes('client_credentials');
  if (usesUserFlow && usesClientCredentials) {
    return "Client credentials can't be combined with the authorization code or implicit grant.";
  }
  if (usesClientCredentials && !hasSecret) {
    return 'Client credentials need an app client with a client secret.';
  }
  return undefined;
}

function validateScopes(state: LoginPagesFormState): string | undefined {
  if (state.oauthFlows.length === 0) return undefined;
  if (state.standardScopes.length + state.customScopes.length === 0) {
    return 'Choose at least one scope for the selected grant types.';
  }
  const needsOpenId = state.standardScopes.some((scope) => SCOPES_REQUIRING_OPENID.includes(scope));
  if (needsOpenId && !state.standardScopes.includes(OPENID_SCOPE)) {
    return 'The Email, Phone and Profile scopes need the OpenID scope.';
  }
  return undefined;
}

/** Cognito's own rules, checked before the request so the errors sit next to their fields. */
export function validateLoginPages(
  state: LoginPagesFormState,
  hasSecret: boolean,
): LoginPagesErrors {
  const usesUserFlow = state.oauthFlows.some((flow) => USER_FLOWS.includes(flow));
  return {
    callbackUrls:
      usesUserFlow && state.callbackUrls.length === 0
        ? 'Add a callback URL for the authorization code or implicit grant.'
        : undefined,
    callbackUrlItems: state.callbackUrls.map(validateAppUrl),
    logoutUrlItems: state.logoutUrls.map(validateAppUrl),
    oauthFlows: validateFlows(state, hasSecret),
    scopes: validateScopes(state),
  };
}

function urlErrorsOfChanges(
  errors: LoginPagesErrors['callbackUrlItems'],
  urls: readonly string[],
  openedUrls: readonly string[],
): LoginPagesErrors['callbackUrlItems'] {
  return errors.map((error, index) => (openedUrls.includes(urls[index] ?? '') ? undefined : error));
}

/** The errors in what the user changed. Stored settings must not block another change. */
export function validateLoginPageChanges(
  opened: LoginPagesFormState,
  edited: LoginPagesFormState,
  hasSecret: boolean,
): LoginPagesErrors {
  const errors = validateLoginPages(edited, hasSecret);
  const changes = changedFields(opened, edited);
  const hasNewFlows = changes.oauthFlows !== undefined;
  const hasNewScopes = changes.standardScopes !== undefined || changes.customScopes !== undefined;
  return {
    callbackUrls: hasNewFlows || changes.callbackUrls ? errors.callbackUrls : undefined,
    callbackUrlItems: urlErrorsOfChanges(
      errors.callbackUrlItems,
      edited.callbackUrls,
      opened.callbackUrls,
    ),
    logoutUrlItems: urlErrorsOfChanges(errors.logoutUrlItems, edited.logoutUrls, opened.logoutUrls),
    oauthFlows: hasNewFlows ? errors.oauthFlows : undefined,
    scopes: hasNewFlows || hasNewScopes ? errors.scopes : undefined,
  };
}

export function hasLoginPagesErrors(errors: LoginPagesErrors): boolean {
  return (
    errors.callbackUrls !== undefined ||
    errors.oauthFlows !== undefined ||
    errors.scopes !== undefined ||
    errors.callbackUrlItems.some(Boolean) ||
    errors.logoutUrlItems.some(Boolean)
  );
}

export function toLoginPagesSettings(state: LoginPagesFormState): AppClientSettings {
  return {
    callbackUrls: state.callbackUrls.map((url) => url.trim()),
    logoutUrls: state.logoutUrls.map((url) => url.trim()),
    supportedIdentityProviders: state.identityProviders,
    allowedOAuthFlows: state.oauthFlows,
    allowedOAuthScopes: [...state.standardScopes, ...state.customScopes],
  };
}
