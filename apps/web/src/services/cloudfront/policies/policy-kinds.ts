import type { PolicyKind, PolicyOptions } from '../cloudfront-types';

interface PolicyKindInfo {
  tab: string;
  /** One policy, in running text. */
  label: string;
  /** The keys of the API, whose path has the kind and "-policies". */
  one: string;
  many: keyof PolicyOptions;
}

export const POLICY_KINDS: Readonly<Record<PolicyKind, PolicyKindInfo>> = {
  cache: { tab: 'Cache', label: 'cache policy', one: 'cachePolicy', many: 'cachePolicies' },
  'origin-request': {
    tab: 'Origin request',
    label: 'origin request policy',
    one: 'originRequestPolicy',
    many: 'originRequestPolicies',
  },
  'response-headers': {
    tab: 'Response headers',
    label: 'response headers policy',
    one: 'responseHeadersPolicy',
    many: 'responseHeadersPolicies',
  },
};

export function isPolicyKind(text: string | undefined): text is PolicyKind {
  return text !== undefined && Object.hasOwn(POLICY_KINDS, text);
}

const MANAGED_PREFIX = 'Managed-';

/**
 * The console's forms and its page of policies show the managed ones without their prefix. A
 * custom policy can have a name that begins like that too.
 */
export function policyLabel(name: string, isManaged: boolean): string {
  return isManaged && name.startsWith(MANAGED_PREFIX) ? name.slice(MANAGED_PREFIX.length) : name;
}
