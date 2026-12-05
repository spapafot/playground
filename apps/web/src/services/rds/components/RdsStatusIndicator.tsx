import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { formatStatus, statusIndicatorType } from '../rds-format';

interface RdsStatusIndicatorProps {
  status: string;
}

/** An RDS resource status as the console shows it ("Available", "Backing-up"). */
export function RdsStatusIndicator({ status }: RdsStatusIndicatorProps) {
  return (
    <StatusIndicator type={statusIndicatorType(status)}>{formatStatus(status)}</StatusIndicator>
  );
}
