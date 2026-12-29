import type { StackEvent } from './cloudformation-types';

export interface EventOperation {
  id: string;
  /** Newest first. */
  events: StackEvent[];
}

const NO_OPERATION = 'No operation';
const FAILED_SUFFIX = '_FAILED';
/** Resources that CloudFormation gave up because another one had failed. */
const CANCELLED_REASON = /^Resource (creation|update|deletion) cancelled/i;

export function hasFailed({ status }: StackEvent): boolean {
  return status?.endsWith(FAILED_SUFFIX) ?? false;
}

/** The events of each operation. The operation with the newest event comes first. */
export function groupByOperation(events: readonly StackEvent[]): EventOperation[] {
  const operations = new Map<string, StackEvent[]>();
  for (const event of events) {
    const id = event.operationId ?? NO_OPERATION;
    const group = operations.get(id);
    if (group) group.push(event);
    else operations.set(id, [event]);
  }
  return [...operations].map(([id, group]) => ({ id, events: group }));
}

/**
 * The first failure of the last operation that failed: everything that failed after it is a
 * result of it. Null once a later operation went well, except the rollback that the failure
 * started. `events` are the newest first.
 */
export function findRootCause(events: readonly StackEvent[]): StackEvent | null {
  for (const operation of groupByOperation(events)) {
    // The creation of a change set is an operation too, but one that does nothing to the stack
    if (operation.events.every(({ status }) => status === null)) continue;
    const failures = operation.events.filter(hasFailed).reverse();
    const cause =
      failures.find(({ statusReason }) => !CANCELLED_REASON.test(statusReason ?? '')) ??
      failures[0];
    if (cause) return cause;
    const isRollback = operation.events.some(({ status }) => status?.includes('ROLLBACK'));
    if (!isRollback) return null;
  }
  return null;
}

/** What the check of the template found in the operation of an event. */
export function validationFailuresOf(event: StackEvent, events: readonly StackEvent[]) {
  return events.flatMap(({ operationId, validation }) =>
    validation && operationId === event.operationId ? [validation] : [],
  );
}
