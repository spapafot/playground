import { EMPTY_VALUE } from '../../../config';
import type { MemoryStrategy } from '../identity-memory/identity-memory-types';
import type { EventRole } from './memory-contents-types';

const ROLE_LABELS: Record<EventRole, string> = {
  USER: 'User',
  ASSISTANT: 'Assistant',
  TOOL: 'Tool',
  OTHER: 'Other',
};

export const EVENT_ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export function formatEventRole(role: string | null): string {
  if (role === null) return 'Data';
  return ROLE_LABELS[role as EventRole] ?? role;
}

/** The name of a record's strategy; the service answers "CUSTOM" for a record without one. */
export function strategyName(
  strategyId: string | null,
  strategies: readonly MemoryStrategy[],
): string {
  if (!strategyId || strategyId === 'CUSTOM') return EMPTY_VALUE;
  return strategies.find(({ id }) => id === strategyId)?.name ?? strategyId;
}
