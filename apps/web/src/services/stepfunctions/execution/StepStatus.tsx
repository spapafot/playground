import StatusIndicator from '@cloudscape-design/components/status-indicator';

import type { StateRunStatus } from './state-runs';
import { STEP_STATUSES } from './step-rows';

export function StepStatus({ status }: { status: StateRunStatus }) {
  const { label, type } = STEP_STATUSES[status];
  return <StatusIndicator type={type}>{label}</StatusIndicator>;
}
