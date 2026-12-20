import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { FINDING_STATUS_LABELS } from './access-analyzer-format';

const STATUS_TYPES: Record<string, 'warning' | 'stopped' | 'success'> = {
  ACTIVE: 'warning',
  ARCHIVED: 'stopped',
  RESOLVED: 'success',
};

export function FindingStatus({ status }: { status: string }) {
  return (
    <StatusIndicator type={STATUS_TYPES[status] ?? 'info'}>
      {FINDING_STATUS_LABELS[status] ?? status}
    </StatusIndicator>
  );
}
