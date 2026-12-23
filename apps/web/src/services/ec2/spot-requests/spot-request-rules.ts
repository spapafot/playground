import type { SpotRequest } from './spot-request-types';

const MAINTAIN = 'maintain';
const ACTIVE = 'active';
/** A fleet that let its instances run can still be cancelled once more, to end them. */
const CANCELLABLE_STATES = new Set(['open', ACTIVE, 'submitted', 'cancelled_running', 'disabled']);
const CHANGING_STATES = new Set(['submitted', 'modifying', 'cancelled_terminating']);
const PENDING_STATUS = 'pending-evaluation';

const STATE_LABELS: Readonly<Record<string, string>> = {
  cancelled_running: 'Cancelled, instances running',
  cancelled_terminating: 'Cancelled, terminating instances',
};

const ALLOCATION_LABELS: Readonly<Record<string, string>> = {
  priceCapacityOptimized: 'Price capacity optimized',
  capacityOptimized: 'Capacity optimized',
  capacityOptimizedPrioritized: 'Capacity optimized, prioritized',
  lowestPrice: 'Lowest price',
  diversified: 'Diversified across all pools',
};

/** The console names the two kinds of requests "fleet" and "instance". */
export function requestTypeOf(request: SpotRequest): 'fleet' | 'instance' {
  return request.fleet ? 'fleet' : 'instance';
}

export function stateLabel(state: string | null): string | undefined {
  return state === null ? undefined : STATE_LABELS[state];
}

export function allocationLabel(strategy: string | null): string | null {
  return strategy === null ? null : (ALLOCATION_LABELS[strategy] ?? strategy);
}

export function canCancel(request: SpotRequest): boolean {
  return request.state !== null && CANCELLABLE_STATES.has(request.state);
}

/** EC2 changes the size only of a fleet that maintains its capacity. */
export function canModifyCapacity(request: SpotRequest): boolean {
  return request.fleet !== null && request.persistence === MAINTAIN && request.state === ACTIVE;
}

/** Will settle by itself within seconds. */
export function isChanging(request: SpotRequest): boolean {
  return (
    (request.state !== null && CHANGING_STATES.has(request.state)) ||
    request.statusCode === PENDING_STATUS
  );
}

/** A maintained fleet below its target, which the emulator fills only when it is modified. */
export function isBelowTarget(request: SpotRequest): boolean {
  return (
    canModifyCapacity(request) &&
    request.fleet !== null &&
    request.fleet.fulfilledCapacity < request.fleet.targetCapacity
  );
}
