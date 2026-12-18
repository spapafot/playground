import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { formatState } from '../archives/archive-state';
import { isConnectionInTransition } from './integration-queries';

const STATUS_TYPES: Record<string, StatusIndicatorProps.Type> = {
  AUTHORIZED: 'success',
  ACTIVE: 'success',
  DEAUTHORIZED: 'stopped',
  INACTIVE: 'stopped',
};

/** The state of a connection or an API destination. */
export function IntegrationStatus({ state }: { state: string }) {
  const type = isConnectionInTransition(state) ? 'in-progress' : (STATUS_TYPES[state] ?? 'error');
  return <StatusIndicator type={type}>{formatState(state)}</StatusIndicator>;
}
