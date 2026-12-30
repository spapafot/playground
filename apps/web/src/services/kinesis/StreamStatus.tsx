import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../config';
import { formatStatus } from './kinesis-format';

const STATUS_TYPES: Readonly<Record<string, StatusIndicatorProps.Type>> = {
  ACTIVE: 'success',
  CREATING: 'in-progress',
  UPDATING: 'in-progress',
  DELETING: 'in-progress',
};

/** The state of a data stream or of a consumer. */
export function StreamStatus({ status }: { status: string | null }) {
  if (!status) return EMPTY_VALUE;
  return (
    <StatusIndicator type={STATUS_TYPES[status] ?? 'info'}>{formatStatus(status)}</StatusIndicator>
  );
}
