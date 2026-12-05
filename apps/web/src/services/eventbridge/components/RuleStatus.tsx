import StatusIndicator from '@cloudscape-design/components/status-indicator';

import type { RuleState } from '../eventbridge-types';

export function RuleStatus({ state }: { state: RuleState }) {
  return state === 'ENABLED' ? (
    <StatusIndicator type="success">Enabled</StatusIndicator>
  ) : (
    <StatusIndicator type="stopped">Disabled</StatusIndicator>
  );
}
