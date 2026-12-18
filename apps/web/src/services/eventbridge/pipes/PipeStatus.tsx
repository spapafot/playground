import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { formatPipeState, isPipeInTransition } from './pipe-state';
import type { PipeState } from './pipe-types';

function statusType(state: PipeState): StatusIndicatorProps.Type {
  if (isPipeInTransition(state)) return 'in-progress';
  if (state === 'RUNNING') return 'success';
  return state === 'STOPPED' ? 'stopped' : 'error';
}

export function PipeStatus({ state }: { state: PipeState }) {
  return <StatusIndicator type={statusType(state)}>{formatPipeState(state)}</StatusIndicator>;
}
