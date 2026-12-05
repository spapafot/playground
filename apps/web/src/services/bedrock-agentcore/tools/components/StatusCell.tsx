import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../../config';
import { toolStatus } from '../tools-format';

/** A status as the console shows it ("Ready", "Creating"); "-" when there is none. */
export function StatusCell({ status }: { status: string | null }) {
  const display = toolStatus(status);
  if (!display) return <>{EMPTY_VALUE}</>;
  return <StatusIndicator type={display.type}>{display.label}</StatusIndicator>;
}
