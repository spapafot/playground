import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../../config';
import type { FieldTexts } from '../../../../utils/edited-form';
import type { KindEntry } from '../../components/KindEntries';
import {
  type AuthorizerInput,
  type CustomClaim,
  describeAuthorizer,
  DISCOVERY_URL_ERROR,
  isDiscoveryUrl,
  type JwtAuthorizer,
  jwtFormValues,
} from '../../components/jwt-authorizer';
import { splitList } from '../../components/value-lists';

/** The settings of a token that are one list of texts. */
export const TEXT_LISTS = ['allowedAudiences', 'allowedClients', 'allowedScopes'] as const;
export type TextList = (typeof TEXT_LISTS)[number];
const TOKEN_LISTS = [...TEXT_LISTS, 'allowedGateways'] as const;
type TokenList = (typeof TOKEN_LISTS)[number];

export type GatewayKind = 'ARN' | 'WORKLOAD_IDENTITY';
export type GatewayEntry = KindEntry<GatewayKind>;
export const NEW_GATEWAY: GatewayEntry = { kind: 'ARN', text: '' };
export const MAX_ALLOWED_GATEWAYS = 10;

export interface ClaimDraft {
  name: string;
  valueType: string;
  operator: string;
  /** Several values are separated by commas. */
  valueText: string;
  /** The claim as it is stored, as one of its values can have a comma. Null for a new one. */
  stored: CustomClaim | null;
}

/** One entry for each input. Null while the setting is switched off. */
export interface InboundAuthValues extends Record<TextList, string[] | null> {
  type: AuthorizerInput['type'];
  /** "Quick create configurations with Cognito": the save makes the provider and the client. */
  isQuickCreate: boolean;
  discoveryUrl: string;
  allowedGateways: GatewayEntry[] | null;
  customClaims: ClaimDraft[] | null;
  /** The form has no field for it, so it stays as it is stored. */
  advertisedScopeMapping: Record<string, string>;
}

export interface InboundAuthErrors {
  discoveryUrl: string | null;
  lists: Record<TokenList, string | null>;
  /** One entry per claim. */
  claimNames: (string | null)[];
  claimValues: (string | null)[];
}

const NO_LIST_ERRORS: InboundAuthErrors['lists'] = {
  allowedAudiences: null,
  allowedClients: null,
  allowedScopes: null,
  allowedGateways: null,
};

export const NO_INBOUND_AUTH_ERRORS: InboundAuthErrors = {
  discoveryUrl: null,
  lists: NO_LIST_ERRORS,
  claimNames: [],
  claimValues: [],
};

const LIST_NOUNS: Record<TextList, string> = {
  allowedAudiences: 'an audience',
  allowedClients: 'a client',
  allowedScopes: 'a scope',
};

const CLAIM_NAME_PATTERN = /^[A-Za-z0-9_.\-:/]+$/;
const GATEWAY_ARN_PATTERN = /^arn:[^:]+:bedrock-agentcore:[^:]*:[^:]*:gateway\/.+$/;
const WORKLOAD_IDENTITY_PATTERN = /^[A-Za-z0-9_.-]{3,255}$/;
const SEVERAL_VALUES_OPERATOR = 'CONTAINS_ANY';

/** A text is compared as a whole, an array by its entries. */
export const OPERATORS_OF_TYPE: Readonly<Record<string, readonly string[]>> = {
  STRING: ['EQUALS'],
  STRING_ARRAY: ['CONTAINS', 'CONTAINS_ANY'],
};

export const NEW_CLAIM: ClaimDraft = {
  name: '',
  valueType: 'STRING',
  operator: 'EQUALS',
  valueText: '',
  stored: null,
};

export function gatewayArn(id: string): string {
  return `arn:aws:bedrock-agentcore:${DEFAULT_REGION}:${DEFAULT_ACCOUNT_ID}:gateway/${id}`;
}

function toClaimDraft(stored: CustomClaim): ClaimDraft {
  const { name, valueType, operator, values } = stored;
  return { name, valueType, operator, valueText: values.join(', '), stored };
}

function entriesOrOff<Entry>(entries: readonly Entry[] = []): Entry[] | null {
  return entries.length > 0 ? [...entries] : null;
}

function toGatewayEntry(text: string): GatewayEntry {
  return { kind: text.startsWith('arn:') ? 'ARN' : 'WORKLOAD_IDENTITY', text };
}

/** An agent without tokens starts with one client to enter, as the console does. */
export function inboundAuthValues(jwt: JwtAuthorizer | null): InboundAuthValues {
  return {
    type: jwt ? 'CUSTOM_JWT' : 'AWS_IAM',
    isQuickCreate: false,
    discoveryUrl: jwt?.discoveryUrl ?? '',
    allowedAudiences: entriesOrOff(jwt?.allowedAudiences),
    allowedClients: jwt ? entriesOrOff(jwt.allowedClients) : [''],
    allowedScopes: entriesOrOff(jwt?.allowedScopes),
    allowedGateways: entriesOrOff(jwt?.allowedGateways.map(toGatewayEntry)),
    customClaims: jwt && jwt.customClaims.length > 0 ? jwt.customClaims.map(toClaimDraft) : null,
    advertisedScopeMapping: jwt?.advertisedScopeMapping ?? {},
  };
}

function toEntries(entries: readonly string[] | null): string[] {
  return (entries ?? []).map((entry) => entry.trim()).filter(Boolean);
}

function toGateways(entries: readonly GatewayEntry[] | null): string[] {
  return toEntries((entries ?? []).map(({ text }) => text));
}

function toClaimValues({ operator, valueText, stored }: ClaimDraft): string[] {
  // Another operator reads the same text in another way
  if (stored?.operator === operator && valueText === stored.values.join(', ')) return stored.values;
  if (operator === SEVERAL_VALUES_OPERATOR) return splitList(valueText);
  return valueText.trim() ? [valueText.trim()] : [];
}

function toJwtAuthorizer(values: InboundAuthValues): JwtAuthorizer {
  return {
    discoveryUrl: values.discoveryUrl.trim(),
    allowedAudiences: toEntries(values.allowedAudiences),
    allowedClients: toEntries(values.allowedClients),
    allowedScopes: toEntries(values.allowedScopes),
    allowedGateways: toGateways(values.allowedGateways),
    customClaims: (values.customClaims ?? []).map((claim) => ({
      name: claim.name.trim(),
      valueType: claim.valueType,
      operator: claim.operator,
      values: toClaimValues(claim),
    })),
    advertisedScopeMapping: values.advertisedScopeMapping,
  };
}

export function toAuthorizerInput(values: InboundAuthValues): AuthorizerInput {
  return values.type === 'CUSTOM_JWT'
    ? { type: 'CUSTOM_JWT', ...toJwtAuthorizer(values) }
    : { type: 'AWS_IAM' };
}

/** How many of the settings that limit a token are switched on. One has to stay. */
export function countTokenLimits(values: InboundAuthValues): number {
  return [...TOKEN_LISTS, 'customClaims' as const].filter((setting) => values[setting] !== null)
    .length;
}

function listError(list: TextList, entries: string[] | null): string | null {
  return entries !== null && toEntries(entries).length === 0 ? `Enter ${LIST_NOUNS[list]}.` : null;
}

function gatewaysError(entries: GatewayEntry[] | null): string | null {
  if (entries === null) return null;
  if (toGateways(entries).length === 0) return 'Enter a gateway.';
  const isKnown = ({ kind, text }: GatewayEntry) => {
    const pattern = kind === 'ARN' ? GATEWAY_ARN_PATTERN : WORKLOAD_IDENTITY_PATTERN;
    return !text.trim() || pattern.test(text.trim());
  };
  return entries.every(isKnown)
    ? null
    : 'Enter the ARN of a gateway or the name of a workload identity.';
}

export function validateInboundAuth(values: InboundAuthValues): InboundAuthErrors {
  if (values.type === 'AWS_IAM' || values.isQuickCreate) return NO_INBOUND_AUTH_ERRORS;
  const claims = values.customClaims ?? [];
  return {
    discoveryUrl: isDiscoveryUrl(values.discoveryUrl) ? null : DISCOVERY_URL_ERROR,
    lists: {
      allowedAudiences: listError('allowedAudiences', values.allowedAudiences),
      allowedClients: listError('allowedClients', values.allowedClients),
      allowedScopes: listError('allowedScopes', values.allowedScopes),
      allowedGateways: gatewaysError(values.allowedGateways),
    },
    claimNames: claims.map(({ name }) =>
      CLAIM_NAME_PATTERN.test(name.trim()) ? null : 'Enter the name of a claim without spaces.',
    ),
    claimValues: claims.map((claim) => (toClaimValues(claim).length > 0 ? null : 'Enter a value.')),
  };
}

/** What the fields say, to name the stored values that a save replaces. */
export function describeInboundAuth(values: InboundAuthValues): FieldTexts {
  return describeAuthorizer(values.type, jwtFormValues(toJwtAuthorizer(values)));
}
