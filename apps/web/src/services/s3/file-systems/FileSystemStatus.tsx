import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { formatStatus, statusType } from './file-system-text';

/** The state of a file system, an access point or a mount target. */
export function FileSystemStatus({ status }: { status: string }) {
  return <StatusIndicator type={statusType(status)}>{formatStatus(status)}</StatusIndicator>;
}
