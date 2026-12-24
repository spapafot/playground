import { wholeNumberError } from '../shared/whole-number';
import type { AssignmentDraft, AssignmentErrors } from './AssignmentField';
import { addedAddressErrors, validateNewIpv6 } from './ip-address-drafts';
import type { AddressAssignment } from './network-interface-types';

/** The largest instance types hold 50 addresses on one network interface. */
const MAX_ADDRESSES = 50;

/** "IPv6 address" of a new network interface as the form holds it. */
export const EMPTY_IPV6_ADDRESS_DRAFT: AssignmentDraft = { mode: 'none', count: '1', values: [''] };

export function ipv6AddressErrors({ mode, count, values }: AssignmentDraft): AssignmentErrors {
  const rowErrors = addedAddressErrors({ unassigned: [], added: values }, [], validateNewIpv6);
  return {
    count: mode === 'auto' ? wholeNumberError(count, 1, MAX_ADDRESSES) : null,
    // One call takes named addresses or a number, so an empty row cannot mean "any address" here
    values:
      mode === 'custom'
        ? values.map((text, index) => rowErrors[index] ?? validateNewIpv6(text.trim()))
        : [],
  };
}

export function hasIpv6AddressErrors({ count, values }: AssignmentErrors): boolean {
  return Boolean(count) || values.some(Boolean);
}

/** What the API takes, or undefined for "Do not assign". */
export function toIpv6AddressAssignment(draft: AssignmentDraft): AddressAssignment | undefined {
  if (draft.mode === 'auto') return { count: Number(draft.count) };
  if (draft.mode === 'custom') return { addresses: draft.values.map((value) => value.trim()) };
  return undefined;
}
