import { isAligned, parseIpv4Cidr } from '../components/cidr';
import type {
  EditableTargetType,
  RouteInput,
  RouteSummary,
  RouteTargetOption,
  RouteTargets,
} from './route-table-types';

/** The target types of Edit routes, in the select's order; only these were probed. */
export const TARGET_TYPE_OPTIONS: ReadonlyArray<{ value: EditableTargetType; label: string }> = [
  { value: 'internet-gateway', label: 'Internet Gateway' },
  { value: 'nat-gateway', label: 'NAT Gateway' },
  { value: 'network-interface', label: 'Network Interface' },
  { value: 'instance', label: 'Instance' },
];

const TARGETS_BY_TYPE: Readonly<Record<EditableTargetType, keyof RouteTargets>> = {
  'internet-gateway': 'internetGateways',
  'nat-gateway': 'natGateways',
  'network-interface': 'networkInterfaces',
  instance: 'instances',
};

const IPV6_CIDR = /^[0-9a-f:]*:[0-9a-f:]*\/(\d|[1-9]\d|1[01]\d|12[0-8])$/i;

export const DESTINATION_REQUIRED_ERROR = 'Enter a destination.';
export const DESTINATION_INVALID_ERROR =
  'Enter a valid IPv4 or IPv6 CIDR block, such as 0.0.0.0/0 or ::/0.';
export const DESTINATION_DUPLICATE_ERROR = 'Another route already uses this destination.';
export const TARGET_TYPE_REQUIRED_ERROR = 'Choose a target type.';
export const TARGET_REQUIRED_ERROR = 'Choose a target.';

/** One row of Edit routes. Read-only rows are the local, endpoint and other routes. */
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
  const editable = isEditableType(route.targetType);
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

/** An IPv4 block of any size with its host bits clear, or an IPv6 block. */
export function isRouteDestination(text: string): boolean {
  const value = text.trim();
  if (value.includes(':')) return IPV6_CIDR.test(value);
  const cidr = parseIpv4Cidr(value);
  return cidr !== null && isAligned(cidr);
}

function destinationKey(destination: string): string {
  return destination.trim().toLowerCase();
}

/**
 * Checks the editable rows. A destination may appear once across all rows, the read-only ones
 * included: the emulator silently replaces a duplicate route instead of refusing it.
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
  const options = targets ? targets[TARGETS_BY_TYPE[targetType]] : [];
  const isListed = options.some((option) => option.id === currentTargetId);
  return currentTargetId && !isListed
    ? [...options, { id: currentTargetId, name: null, state: null }]
    : options;
}
