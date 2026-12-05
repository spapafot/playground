import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { formatState, stateIndicatorType } from '../lightsail-format';

/** Any Lightsail state in sentence case with its icon: "Running", "In-use", "Pending validation". */
export function ResourceStateIndicator({ state }: { state: string | null | undefined }) {
  return <StatusIndicator type={stateIndicatorType(state)}>{formatState(state)}</StatusIndicator>;
}
