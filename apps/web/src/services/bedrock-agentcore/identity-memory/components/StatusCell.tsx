import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../../config';
import type { StatusDisplay } from '../identity-memory-format';

/** A status cell or value; "-" when there is no status. */
export function StatusCell({ status }: { status: StatusDisplay | null }) {
  if (!status) return <>{EMPTY_VALUE}</>;
  return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
}
