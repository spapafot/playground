import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../../config';
import { runtimeStatus } from '../runtime-format';

/** The status of an agent runtime or endpoint, as a status indicator. */
export function RuntimeStatus({ status }: { status: string | null }) {
  const shown = runtimeStatus(status);
  if (!shown) return <>{EMPTY_VALUE}</>;
  return <StatusIndicator type={shown.type}>{shown.label}</StatusIndicator>;
}
