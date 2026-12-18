import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { formatState, isInTransition } from './archive-state';

const STATUS_TYPES: Record<string, StatusIndicatorProps.Type> = {
  ENABLED: 'success',
  COMPLETED: 'success',
  DISABLED: 'stopped',
  CANCELLED: 'stopped',
};

/** The state of an archive or a replay. */
export function ArchiveStatus({ state }: { state: string }) {
  const type = isInTransition(state) ? 'in-progress' : (STATUS_TYPES[state] ?? 'error');
  return <StatusIndicator type={type}>{formatState(state)}</StatusIndicator>;
}
