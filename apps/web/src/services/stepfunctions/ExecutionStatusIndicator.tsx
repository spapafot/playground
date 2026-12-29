import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { executionStatusView } from './stepfunctions-format';

export function ExecutionStatusIndicator({ status }: { status: string }) {
  const { label, type } = executionStatusView(status);
  return <StatusIndicator type={type}>{label}</StatusIndicator>;
}
