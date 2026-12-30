import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { formatStatus } from './firehose-format';

const STATUS_TYPES: Readonly<Record<string, StatusIndicatorProps.Type>> = {
  ACTIVE: 'success',
  CREATING: 'in-progress',
  DELETING: 'in-progress',
  CREATING_FAILED: 'error',
  DELETING_FAILED: 'error',
};

export function StreamStatus({ status }: { status: string }) {
  return (
    <StatusIndicator type={STATUS_TYPES[status] ?? 'info'}>{formatStatus(status)}</StatusIndicator>
  );
}
