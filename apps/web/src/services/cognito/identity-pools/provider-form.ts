import type {
  AmbiguousRoleResolution,
  ClaimMapping,
  ProviderDetails,
  ProviderInput,
  ProviderKind,
  RoleMapping,
  RuleMatchType,
} from './identity-pool-types';
import { isSocialProvider, SOCIAL_PROVIDERS } from './provider-sources';

export const MAX_RULES = 25;
export const MAX_CLAIM_MAPPINGS = 50;
const MAX_CLAIM_LENGTH = 64;
const MAX_VALUE_LENGTH = 128;
const MAX_APP_ID_LENGTH = 128;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
/** The API's rules; a client ID has word characters only. */
const USER_POOL_ID_PATTERN = /^[\w-]+_[0-9a-zA-Z]+$/;
const CLIENT_ID_PATTERN = /^\w+$/;
const DEVELOPER_NAME_PATTERN = /^[\w.-]+$/;
const REQUIRED = 'Enter a value for this required field.';

export interface RuleDraft {
  claim: string;
  matchType: RuleMatchType;
  value: string;
  roleArn: string;
}

export interface ClaimDraft {
  tagKey: string;
  claim: string;
}

export interface RoleSettingsValues {
  selection: 'Default' | 'Rules' | 'Token';
  rules: RuleDraft[];
  ambiguousRoleResolution: AmbiguousRoleResolution;
}

export interface ClaimMappingValues {
  mode: ClaimMapping['mode'];
  claims: ClaimDraft[];
}

/** The fields of every kind; a kind uses its own. */
export interface ProviderValues {
  userPoolId: string;
  clientId: string;
  appId: string;
  consumerSecret: string;
  arn: string;
  developerProviderName: string;
  roleSettings: RoleSettingsValues;
  claimMapping: ClaimMappingValues;
}

export type ProviderIdField =
  'userPoolId' | 'clientId' | 'appId' | 'consumerSecret' | 'arn' | 'developerProviderName';
export type ProviderIdErrors = Partial<Record<ProviderIdField, string>>;
export type RuleErrors = Partial<Record<'claim' | 'value' | 'roleArn', string>>;
export type ClaimErrors = Partial<Record<keyof ClaimDraft, string>>;

export interface ProviderErrors {
  ids: ProviderIdErrors;
  /** One entry per rule and per claim, in their order. */
  rules: RuleErrors[];
  claims: ClaimErrors[];
}

export const EMPTY_RULE: RuleDraft = { claim: '', matchType: 'Equals', value: '', roleArn: '' };
export const EMPTY_CLAIM: ClaimDraft = { tagKey: '', claim: '' };

/** The roles that the settings name. Those of the "Token" selection stand in the user's token. */
export function rolesOfUsers(
  authenticatedRoleArn: string | null,
  { selection, rules }: Pick<RoleSettingsValues, 'selection' | 'rules'>,
): string[] {
  const ruleRoles = selection === 'Rules' ? rules.map((rule) => rule.roleArn) : [];
  return [authenticatedRoleArn ?? '', ...ruleRoles].filter(Boolean);
}

export function emptyProviderValues(): ProviderValues {
  return {
    userPoolId: '',
    clientId: '',
    appId: '',
    consumerSecret: '',
    arn: '',
    developerProviderName: '',
    roleSettings: toRoleSettingsValues(null),
    claimMapping: { mode: 'inactive', claims: [EMPTY_CLAIM] },
  };
}

export function toRoleSettingsValues(mapping: RoleMapping | null): RoleSettingsValues {
  return {
    selection: mapping?.type ?? 'Default',
    // The form opens with one empty rule, for the user who chooses rules
    rules: mapping && mapping.rules.length > 0 ? mapping.rules : [EMPTY_RULE],
    ambiguousRoleResolution: mapping?.ambiguousRoleResolution ?? 'AuthenticatedRole',
  };
}

export function toRoleMapping(values: RoleSettingsValues): RoleMapping | null {
  if (values.selection === 'Default') return null;
  return {
    type: values.selection,
    ambiguousRoleResolution: values.ambiguousRoleResolution,
    rules:
      values.selection === 'Rules'
        ? values.rules.map((rule) => ({
            ...rule,
            claim: rule.claim.trim(),
            value: rule.value.trim(),
          }))
        : [],
  };
}

export function toClaimMappingValues(mapping: ClaimMapping): ClaimMappingValues {
  const claims = Object.entries(mapping.tags).map(([tagKey, claim]) => ({ tagKey, claim }));
  return {
    mode: mapping.mode,
    claims: mapping.mode === 'custom' && claims.length > 0 ? claims : [EMPTY_CLAIM],
  };
}

export function toClaimMapping(values: ClaimMappingValues): ClaimMapping {
  return {
    mode: values.mode,
    tags:
      values.mode === 'custom'
        ? Object.fromEntries(
            values.claims.map(({ tagKey, claim }) => [tagKey.trim(), claim.trim()]),
          )
        : {},
  };
}

function validateLength(text: string, maxLength: number, name: string): string | undefined {
  return text.length > maxLength ? `${name} must be ${maxLength} characters or fewer` : undefined;
}

export function validateRoleSettings(values: RoleSettingsValues): RuleErrors[] {
  if (values.selection !== 'Rules') return [];
  return values.rules.map((rule) => {
    const claim = rule.claim.trim();
    const value = rule.value.trim();
    return withoutEmpty({
      claim: claim ? validateLength(claim, MAX_CLAIM_LENGTH, 'Claim') : REQUIRED,
      value: value ? validateLength(value, MAX_VALUE_LENGTH, 'Value') : REQUIRED,
      roleArn: rule.roleArn ? undefined : REQUIRED,
    });
  });
}

export function validateClaimMapping(values: ClaimMappingValues): ClaimErrors[] {
  if (values.mode !== 'custom') return [];
  const keys = values.claims.map(({ tagKey }) => tagKey.trim());
  return values.claims.map((draft, index) => {
    const tagKey = draft.tagKey.trim();
    const claim = draft.claim.trim();
    let keyError = tagKey
      ? validateLength(tagKey, MAX_TAG_KEY_LENGTH, 'Tag key')
      : 'A tag key is required for session tags.';
    if (tagKey && keys.indexOf(tagKey) < index) keyError = 'Tag keys must be unique.';
    return withoutEmpty({
      tagKey: keyError,
      claim: claim
        ? validateLength(claim, MAX_TAG_VALUE_LENGTH, 'Claim')
        : 'A claim is required for session tags.',
    });
  });
}

function validateClientId(clientId: string): string | undefined {
  if (!clientId) return 'App client ID is required';
  return CLIENT_ID_PATTERN.test(clientId) && clientId.length <= MAX_APP_ID_LENGTH
    ? undefined
    : 'Enter the ID of an app client, which has only letters, numbers and underscores.';
}

function validateUserPoolId(userPoolId: string): string | undefined {
  if (!userPoolId) return 'User pool ID is required';
  return USER_POOL_ID_PATTERN.test(userPoolId)
    ? undefined
    : 'Enter a user pool ID, such as us-east-1_EXAMPLE.';
}

function validateDeveloperName(name: string): string | undefined {
  if (!name) return 'Developer provider name is required';
  if (!DEVELOPER_NAME_PATTERN.test(name)) {
    return 'Use letters, numbers, periods, underscores and hyphens.';
  }
  return validateLength(name, MAX_APP_ID_LENGTH, 'Developer provider name');
}

/** Twitter keeps both values in one field, "<key>;<secret>", so a key cannot have a semicolon. */
export function validateAppId(kind: ProviderKind, appId: string): string | undefined {
  if (!isSocialProvider(kind)) return undefined;
  const { idLabel } = SOCIAL_PROVIDERS[kind];
  if (!appId) return `${idLabel} is required`;
  if (kind === 'twitter' && appId.includes(';')) return `${idLabel} can't have a semicolon`;
  return validateLength(appId, MAX_APP_ID_LENGTH, idLabel);
}

export function validateProviderIds(kind: ProviderKind, values: ProviderValues): ProviderIdErrors {
  switch (kind) {
    case 'cognito':
      return withoutEmpty({
        userPoolId: validateUserPoolId(values.userPoolId.trim()),
        clientId: validateClientId(values.clientId.trim()),
      });
    case 'oidc':
      return values.arn ? {} : { arn: 'OIDC provider is required' };
    case 'saml':
      return values.arn ? {} : { arn: 'SAML provider is required' };
    case 'developer':
      return withoutEmpty({
        developerProviderName: validateDeveloperName(values.developerProviderName.trim()),
      });
    default:
      return withoutEmpty({
        appId: validateAppId(kind, values.appId.trim()),
        consumerSecret:
          kind === 'twitter' && !values.consumerSecret.trim()
            ? 'Consumer secret is required'
            : undefined,
      });
  }
}

export function validateProvider(kind: ProviderKind, values: ProviderValues): ProviderErrors {
  return {
    ids: validateProviderIds(kind, values),
    rules: kind === 'developer' ? [] : validateRoleSettings(values.roleSettings),
    claims: kind === 'developer' ? [] : validateClaimMapping(values.claimMapping),
  };
}

export function hasErrors(errors: ProviderErrors): boolean {
  return [errors.ids, ...errors.rules, ...errors.claims].some(
    (fields) => Object.keys(fields).length > 0,
  );
}

function toProviderDetails(kind: ProviderKind, values: ProviderValues): ProviderDetails {
  switch (kind) {
    case 'cognito':
      return { kind, userPoolId: values.userPoolId.trim(), clientId: values.clientId.trim() };
    case 'oidc':
    case 'saml':
      return { kind, arn: values.arn };
    case 'developer':
      return { kind, developerProviderName: values.developerProviderName.trim() };
    default:
      return { kind, appId: values.appId.trim() };
  }
}

export function toProviderInput(kind: ProviderKind, values: ProviderValues): ProviderInput {
  const details = toProviderDetails(kind, values);
  if (kind === 'developer') return details;
  return {
    ...details,
    ...(kind === 'twitter' ? { consumerSecret: values.consumerSecret.trim() } : {}),
    roleMapping: toRoleMapping(values.roleSettings),
    claimMapping: toClaimMapping(values.claimMapping),
  };
}

function withoutEmpty<Errors extends object>(errors: Errors): Errors {
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as Errors;
}
