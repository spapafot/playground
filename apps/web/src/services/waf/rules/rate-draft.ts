import { errorsOfChanges } from '../../../utils/edited-form';
import type { WafJson } from '../waf-types';
import {
  buildCombined,
  type CombinedDraft,
  type CombinedErrors,
  findCombinedErrors,
  hasCombinedErrors,
  parseCombined,
} from './combined-draft';
import { groupIn, groupsIn, isGroup, onlyMember, textIn } from './json-members';
import {
  buildTransformations,
  NO_TRANSFORMATION,
  parseTransformations,
  type TransformationDraft,
} from './text-transformations';

/** By their name in the API. */
export type CustomKeyKind =
  | 'IP'
  | 'ForwardedIP'
  | 'Header'
  | 'Cookie'
  | 'QueryArgument'
  | 'QueryString'
  | 'UriPath'
  | 'HTTPMethod'
  | 'LabelNamespace'
  | 'JA3Fingerprint'
  | 'JA4Fingerprint'
  | 'ASN';

export interface CustomKeyDraft {
  kind: CustomKeyKind;
  /** Of the header, cookie, query argument or label namespace. */
  name: string;
  fallback: string;
  transformations: TransformationDraft[];
}

export type Aggregation = 'IP' | 'FORWARDED_IP' | 'CUSTOM_KEYS' | 'CONSTANT';

export interface RateDraft {
  limit: string;
  /** In seconds. */
  evaluationWindow: string;
  aggregation: Aggregation;
  addressHeader: string;
  addressFallback: string;
  customKeys: CustomKeyDraft[];
  /** Null when all requests count. */
  scopeDown: CombinedDraft | null;
}

const LIMIT_MIN = 10;
const LIMIT_MAX = 2_000_000_000;
const CUSTOM_KEYS_MAX = 5;
const HEADER_NAME_PATTERN = /^[\w-]+$/;
export const DEFAULT_EVALUATION_WINDOW = '300';

export const NEW_CUSTOM_KEY: Readonly<CustomKeyDraft> = {
  kind: 'Header',
  name: '',
  fallback: 'MATCH',
  transformations: [...NO_TRANSFORMATION],
};

export const NEW_RATE: Readonly<RateDraft> = {
  limit: '',
  evaluationWindow: DEFAULT_EVALUATION_WINDOW,
  aggregation: 'IP',
  addressHeader: 'X-Forwarded-For',
  addressFallback: 'MATCH',
  customKeys: [],
  scopeDown: null,
};

export const hasKeyName = (kind: CustomKeyKind) =>
  ['Header', 'Cookie', 'QueryArgument', 'LabelNamespace'].includes(kind);
export const hasKeyTransformations = (kind: CustomKeyKind) =>
  ['Header', 'Cookie', 'QueryArgument', 'QueryString', 'UriPath'].includes(kind);
export const hasKeyFallback = (kind: CustomKeyKind) =>
  kind === 'JA3Fingerprint' || kind === 'JA4Fingerprint';
const nameMember = (kind: CustomKeyKind) => (kind === 'LabelNamespace' ? 'Namespace' : 'Name');

function parseCustomKey(key: WafJson): CustomKeyDraft | null {
  const member = onlyMember(key);
  if (!member) return null;
  const kind = member[0] as CustomKeyKind;
  const content = member[1];
  return {
    kind,
    name: textIn(content, nameMember(kind)),
    fallback: textIn(content, 'FallbackBehavior') || NEW_CUSTOM_KEY.fallback,
    transformations: hasKeyTransformations(kind)
      ? parseTransformations(content)
      : [...NO_TRANSFORMATION],
  };
}

function buildCustomKey({ kind, name, fallback, transformations }: CustomKeyDraft): WafJson {
  return {
    [kind]: {
      ...(hasKeyName(kind) && { [nameMember(kind)]: name.trim() }),
      ...(hasKeyFallback(kind) && { FallbackBehavior: fallback }),
      ...(hasKeyTransformations(kind) && {
        TextTransformations: buildTransformations(transformations),
      }),
    },
  };
}

/** Whether the address is taken from a header, which then has to be named. */
export function usesAddressHeader({ aggregation, customKeys }: RateDraft): boolean {
  return (
    aggregation === 'FORWARDED_IP' ||
    (aggregation === 'CUSTOM_KEYS' && customKeys.some(({ kind }) => kind === 'ForwardedIP'))
  );
}

/** The fields for a rate-based statement. Null for another kind, or for a part without fields. */
export function parseRate(statement: WafJson): RateDraft | null {
  const member = onlyMember(statement);
  if (member?.[0] !== 'RateBasedStatement') return null;
  const [, content] = member;
  const customKeys = groupsIn(content, 'CustomKeys').map(parseCustomKey);
  const scopeDown = isGroup(content.ScopeDownStatement)
    ? parseCombined(content.ScopeDownStatement)
    : null;
  const isShown = customKeys.every((key) => key !== null);
  if (!isShown || (content.ScopeDownStatement !== undefined && !scopeDown)) return null;
  const header = groupIn(content, 'ForwardedIPConfig');
  return {
    limit: textIn(content, 'Limit'),
    evaluationWindow: textIn(content, 'EvaluationWindowSec'),
    aggregation: textIn(content, 'AggregateKeyType') as Aggregation,
    addressHeader: textIn(header, 'HeaderName') || NEW_RATE.addressHeader,
    addressFallback: textIn(header, 'FallbackBehavior') || NEW_RATE.addressFallback,
    customKeys,
    scopeDown,
  };
}

export function buildRate(draft: RateDraft): WafJson {
  const { limit, evaluationWindow, aggregation, customKeys, scopeDown } = draft;
  return {
    RateBasedStatement: {
      Limit: Number(limit),
      ...(evaluationWindow && { EvaluationWindowSec: Number(evaluationWindow) }),
      AggregateKeyType: aggregation,
      ...(usesAddressHeader(draft) && {
        ForwardedIPConfig: {
          HeaderName: draft.addressHeader.trim(),
          FallbackBehavior: draft.addressFallback,
        },
      }),
      ...(aggregation === 'CUSTOM_KEYS' && { CustomKeys: customKeys.map(buildCustomKey) }),
      ...(scopeDown && { ScopeDownStatement: buildCombined(scopeDown) }),
    },
  };
}

export interface RateErrors {
  limit?: string;
  addressHeader?: string;
  customKeys?: string;
  /** By the position of the key. */
  customKeyNames: (string | undefined)[];
  scopeDown?: CombinedErrors;
  missingScopeDown?: string;
}

function findCustomKeysError({ aggregation, customKeys }: RateDraft): string | undefined {
  if (aggregation !== 'CUSTOM_KEYS') return undefined;
  if (customKeys.length === 0) return 'Add at least one key.';
  if (customKeys.length > CUSTOM_KEYS_MAX) return `Up to ${CUSTOM_KEYS_MAX} keys are possible.`;
  const [first, ...others] = customKeys;
  const isAddressAlone =
    others.length === 0 && (first?.kind === 'IP' || first?.kind === 'ForwardedIP');
  return isAddressAlone
    ? 'Combine the IP address with another key, or choose it as the request aggregation itself.'
    : undefined;
}

/** Without errors about what is still as in `opened`, which is stored. */
export function findRateErrors(draft: RateDraft, opened?: RateDraft): RateErrors {
  const limit = Number(draft.limit);
  const isLimit = Number.isInteger(limit) && limit >= LIMIT_MIN && limit <= LIMIT_MAX;
  const isHeader = HEADER_NAME_PATTERN.test(draft.addressHeader.trim());
  const errors: RateErrors = {
    limit: isLimit
      ? undefined
      : `Rate limit must be between ${LIMIT_MIN} and ${LIMIT_MAX.toLocaleString('en-US')}.`,
    addressHeader:
      usesAddressHeader(draft) && !isHeader
        ? 'Enter the name of a header, such as X-Forwarded-For.'
        : undefined,
    customKeys: findCustomKeysError(draft),
    customKeyNames:
      draft.aggregation === 'CUSTOM_KEYS'
        ? draft.customKeys.map(({ kind, name }) =>
            hasKeyName(kind) && !name.trim() ? 'Enter a name.' : undefined,
          )
        : [],
    scopeDown: draft.scopeDown ? findCombinedErrors(draft.scopeDown, opened?.scopeDown) : undefined,
    missingScopeDown:
      draft.aggregation === 'CONSTANT' && !draft.scopeDown
        ? 'Count all needs a rule statement that says which requests count.'
        : undefined,
  };
  const changed = errorsOfChanges(errors, draft, opened, {
    addressHeader: ['addressHeader', 'aggregation', 'customKeys'],
    customKeys: ['aggregation', 'customKeys'],
    customKeyNames: ['aggregation', 'customKeys'],
    missingScopeDown: ['aggregation', 'scopeDown'],
  });
  return { ...changed, customKeyNames: changed.customKeyNames ?? [] };
}

export function hasRateErrors(errors: RateErrors): boolean {
  const { limit, addressHeader, customKeys, customKeyNames, scopeDown, missingScopeDown } = errors;
  return (
    Boolean(limit ?? addressHeader ?? customKeys ?? missingScopeDown) ||
    customKeyNames.some(Boolean) ||
    (scopeDown !== undefined && hasCombinedErrors(scopeDown))
  );
}
