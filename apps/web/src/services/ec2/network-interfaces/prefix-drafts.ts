import { parseIpv4Cidr } from '../../vpc/components/cidr';
import { wholeNumberError } from '../shared/whole-number';
import type { AssignmentMode } from './AssignmentField';
import { DUPLICATE_ADDRESS_ERROR, validateNewIpv6 } from './ip-address-drafts';
import type { PrefixAssignment } from './network-interface-types';

export type PrefixFamily = 'IPv4' | 'IPv6';

/** The largest instance types hold 50 addresses or prefixes on one network interface. */
const MAX_PREFIXES = 50;
const IPV4_PREFIX_SUFFIX = '/28';
const IPV6_PREFIX_SUFFIX = '/80';

/** "IPv4 prefix delegation" or "IPv6 prefix delegation" as the form holds it. */
export interface PrefixDraft {
  mode: AssignmentMode;
  count: string;
  prefixes: string[];
}

export const EMPTY_PREFIX_DRAFT: PrefixDraft = { mode: 'none', count: '1', prefixes: [''] };

export interface PrefixErrors {
  count: string | null;
  prefixes: Array<string | null>;
}

function prefixError(family: PrefixFamily, prefix: string): string | null {
  if (family === 'IPv4') {
    return prefix.endsWith(IPV4_PREFIX_SUFFIX) && parseIpv4Cidr(prefix)
      ? null
      : 'Enter an IPv4 prefix with a /28 mask, such as 172.31.0.16/28.';
  }
  const address = prefix.slice(0, -IPV6_PREFIX_SUFFIX.length);
  return prefix.endsWith(IPV6_PREFIX_SUFFIX) && !validateNewIpv6(address)
    ? null
    : 'Enter an IPv6 prefix with an /80 mask, such as 2001:db8:0:0:1::/80.';
}

export function prefixErrors(family: PrefixFamily, draft: PrefixDraft): PrefixErrors {
  return {
    count: draft.mode === 'auto' ? wholeNumberError(draft.count, 1, MAX_PREFIXES) : null,
    prefixes:
      draft.mode === 'custom'
        ? draft.prefixes.map((text, index) => {
            const prefix = text.trim();
            const isDuplicate = draft.prefixes.some(
              (other, otherIndex) => otherIndex < index && other.trim() === prefix,
            );
            return isDuplicate && prefix ? DUPLICATE_ADDRESS_ERROR : prefixError(family, prefix);
          })
        : [],
  };
}

export function hasPrefixErrors({ count, prefixes }: PrefixErrors): boolean {
  return Boolean(count) || prefixes.some(Boolean);
}

/** What the API takes, or undefined for "Do not assign". */
export function toPrefixAssignment(draft: PrefixDraft): PrefixAssignment | undefined {
  if (draft.mode === 'auto') return { count: Number(draft.count) };
  if (draft.mode === 'custom') return { prefixes: draft.prefixes.map((prefix) => prefix.trim()) };
  return undefined;
}
