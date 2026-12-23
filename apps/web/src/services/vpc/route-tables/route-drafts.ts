import { isAligned, parseIpv4Cidr } from '../components/cidr';
import { normalizeIpv6Cidr, parseIpv6Cidr } from '../components/ipv6-cidr';
import type {
  EditableTargetType,
  RouteInput,
  RouteSummary,
  RouteTargetOption,
  RouteTargets,
} from './route-table-types';

/** The target types of Edit routes, in the select's order. */
export const TARGET_TYPE_OPTIONS: ReadonlyArray<{ value: EditableTargetType; label: string }> = [
  { value: 'egress-only-internet-gateway', label: 'Egress Only Internet Gateway' },
  { value: 'gateway-load-balancer-endpoint', label: 'Gateway Load Balancer Endpoint' },
  { value: 'instance', label: 'Instance' },
  { value: 'internet-gateway', label: 'Internet Gateway' },
  { value: 'nat-gateway', label: 'NAT Gateway' },
  { value: 'network-interface', label: 'Network Interface' },
  { value: 'peering-connection', label: 'Peering Connection' },
  { value: 'transit-gateway', label: 'Transit Gateway' },
  { value: 'virtual-private-gateway', label: 'Virtual Private Gateway' },
];

const PREFIX_LIST_ID = /^pl-[0-9a-f]+$/i;

export const DESTINATION_REQUIRED_ERROR = 'Enter a destination.';
export const DESTINATION_INVALID_ERROR =
  'Enter a valid IPv4 or IPv6 CIDR block, such as 0.0.0.0/0 or ::/0, or choose a prefix list.';
export const DESTINATION_DUPLICATE_ERROR = 'Another route already uses this destination.';
export const EGRESS_ONLY_DESTINATION_ERROR =
  'An egress-only internet gateway takes IPv6 destinations only, such as ::/0.';
export const ENDPOINT_DESTINATION_ERROR =
  'A Gateway Load Balancer endpoint takes a CIDR block as its destination.';
export const TARGET_TYPE_REQUIRED_ERROR = 'Choose a target type.';
export const TARGET_REQUIRED_ERROR = 'Choose a target.';

/** One row of Edit routes. Read-only rows are the local, endpoint, propagated and other routes. */
export interface RouteDraft {
  key: number;
  readOnly: boolean;
  destination: string;
  targetType: EditableTargetType | null;
  targetId: string | null;
  /** The saved route's state and flag; null and false for a new row. */
  state: string | null;
  propagated: boolean;
  /** Read-only rows show the saved target as it is. */
  savedRoute: RouteSummary | null;
}

export interface RouteDraftErrors {
  destination?: string;
  targetType?: string;
  targetId?: string;
}

let nextRouteKey = 0;

function nextKey(): number {
  nextRouteKey += 1;
  return nextRouteKey;
}

function isEditableType(type: RouteSummary['targetType']): type is EditableTargetType {
  return TARGET_TYPE_OPTIONS.some((option) => option.value === type);
}

export function toRouteDraft(route: RouteSummary): RouteDraft {
  const editable = !route.propagated && isEditableType(route.targetType);
  return {
    key: nextKey(),
    readOnly: !editable,
    destination: route.destination,
    targetType: editable ? (route.targetType as EditableTargetType) : null,
    targetId: route.targetId,
    state: route.state,
    propagated: route.propagated,
    savedRoute: route,
  };
}

export function newRouteDraft(): RouteDraft {
  return {
    key: nextKey(),
    readOnly: false,
    destination: '',
    targetType: null,
    targetId: null,
    state: null,
    propagated: false,
    savedRoute: null,
  };
}

function isPrefixList(destination: string): boolean {
  return PREFIX_LIST_ID.test(destination.trim());
}

/** An IPv4 block of any size with its host bits clear, an IPv6 block or a prefix list ID. */
export function isRouteDestination(text: string): boolean {
  const value = text.trim();
  if (isPrefixList(value)) return true;
  if (value.includes(':')) return parseIpv6Cidr(value) !== null;
  const cidr = parseIpv4Cidr(value);
  return cidr !== null && isAligned(cidr);
}

/** One spelling for equal destinations: 2001:0db8::/32 is the route of 2001:db8::/32. */
function destinationKey(destination: string): string {
  return normalizeIpv6Cidr(destination).toLowerCase();
}

/** What some targets ask of the destination; the emulator takes any block. */
function targetDestinationError({ destination, targetType }: RouteDraft): string | undefined {
  if (targetType === 'gateway-load-balancer-endpoint' && isPrefixList(destination)) {
    return ENDPOINT_DESTINATION_ERROR;
  }
  const isIpv4 = !destination.includes(':') && !isPrefixList(destination);
  if (targetType === 'egress-only-internet-gateway' && isIpv4) return EGRESS_ONLY_DESTINATION_ERROR;
  return undefined;
}

/**
 * Checks the editable rows. A destination may appear once across all rows, the read-only ones
 * included.
 */
export function validateRouteDrafts(drafts: readonly RouteDraft[]): RouteDraftErrors[] {
  return drafts.map((draft, index) => {
    if (draft.readOnly) return {};
    const errors: RouteDraftErrors = {};
    const key = destinationKey(draft.destination);
    if (!key) errors.destination = DESTINATION_REQUIRED_ERROR;
    else if (!isRouteDestination(draft.destination)) {
      errors.destination = DESTINATION_INVALID_ERROR;
    } else if (
      drafts.some(
        (other, otherIndex) =>
          otherIndex !== index &&
          destinationKey(other.destination) === key &&
          (other.readOnly || otherIndex < index),
      )
    ) {
      errors.destination = DESTINATION_DUPLICATE_ERROR;
    } else {
      errors.destination = targetDestinationError(draft);
    }
    if (!draft.targetType) errors.targetType = TARGET_TYPE_REQUIRED_ERROR;
    else if (!draft.targetId) errors.targetId = TARGET_REQUIRED_ERROR;
    return errors;
  });
}

export function hasRouteErrors(errors: readonly RouteDraftErrors[]): boolean {
  return errors.some((error) => Object.values(error).some(Boolean));
}

/** The editable rows as the API takes them; the API diffs them against the table. */
export function toRouteInputs(drafts: readonly RouteDraft[]): RouteInput[] {
  return drafts.flatMap((draft) =>
    !draft.readOnly && draft.targetType && draft.targetId
      ? [
          {
            destination: draft.destination.trim(),
            targetType: draft.targetType,
            targetId: draft.targetId,
          },
        ]
      : [],
  );
}

/**
 * The target select's choices for a type. A saved target that is no longer offered (a
 * terminated instance, a deleted NAT gateway) stays as a choice, so the row keeps its value.
 */
export function targetOptionsFor(
  targets: RouteTargets | undefined,
  targetType: EditableTargetType | null,
  currentTargetId: string | null,
): RouteTargetOption[] {
  if (!targetType) return [];
  const options = targets ? targets[targetType] : [];
  const isListed = options.some((option) => option.id === currentTargetId);
  return currentTargetId && !isListed
    ? [...options, { id: currentTargetId, name: null, state: null }]
    : options;
}
