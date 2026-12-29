import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import { statusTone, type StatusTone } from '../stack-status';

const INDICATORS: Record<StatusTone, StatusIndicatorProps.Type> = {
  error: 'error',
  success: 'success',
  // The console shows its blue "i", not a spinner
  progress: 'info',
  inactive: 'stopped',
  warning: 'warning',
};

/** A status as CloudFormation writes it, for example "CREATE_COMPLETE". */
export function StackStatus({ status }: { status: string | null }) {
  if (!status) return EMPTY_VALUE;
  return <StatusIndicator type={INDICATORS[statusTone(status)]}>{status}</StatusIndicator>;
}
