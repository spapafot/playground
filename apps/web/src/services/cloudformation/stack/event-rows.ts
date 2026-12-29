import type { StackEvent } from '../cloudformation-types';
import { groupByOperation } from '../root-cause';

/** A row of the events table: an operation, or one of its events below it. */
export interface EventRow {
  id: string;
  operationId: string;
  /** Null for the row of the operation. */
  event: StackEvent | null;
  children: EventRow[];
}

function matches(event: StackEvent, searchText: string): boolean {
  return [
    event.operationId,
    event.logicalId,
    event.physicalId,
    event.resourceType,
    event.status,
    event.detailedStatus,
    event.statusReason,
  ].some((text) => text?.toLowerCase().includes(searchText));
}

/**
 * The events with a status. The results of the check of the template belong to the failure of the
 * stack, and the creation of a change set does nothing to the stack.
 */
export function shownEvents(events: readonly StackEvent[], searchText = ''): StackEvent[] {
  const text = searchText.trim().toLowerCase();
  return events.filter((event) => event.status !== null && (!text || matches(event, text)));
}

export function toEventRows(events: readonly StackEvent[], isAscending = false): EventRow[] {
  const rows = groupByOperation(events).map(({ id, events: group }): EventRow => {
    const children = group.map((event): EventRow => {
      return { id: event.id, operationId: id, event, children: [] };
    });
    return {
      id: `operation-${id}`,
      operationId: id,
      event: null,
      children: isAscending ? children.reverse() : children,
    };
  });
  return isAscending ? rows.reverse() : rows;
}
