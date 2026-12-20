import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';

const AVAILABLE = 'AVAILABLE';
const FAILED_STATUSES = new Set(['FAILED', 'PENDING_CERTIFICATE_REIMPORT']);

export function DomainNameStatus({ status }: { status: string | null }) {
  if (status === null) return <>{EMPTY_VALUE}</>;
  const label = status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, ' ');
  if (status === AVAILABLE) return <StatusIndicator type="success">{label}</StatusIndicator>;
  if (FAILED_STATUSES.has(status)) return <StatusIndicator type="error">{label}</StatusIndicator>;
  return <StatusIndicator type="in-progress">{label}</StatusIndicator>;
}
