import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { isSourceChanging } from '../../health-checks-queries';
import type { HealthCheckSource } from '../../route53-types';

/** The form of the health check calls a source that is ready "Available", so this does too. */
const LABELS: Readonly<Record<string, string>> = {
  CREATE_PENDING: 'Creating',
  CREATE_IN_PROGRESS: 'Creating',
  CREATE_COMPLETED: 'Available',
  CREATE_FAILED: 'Creation failed',
  DELETE_PENDING: 'Deleting',
  DELETE_IN_PROGRESS: 'Deleting',
  DELETE_COMPLETED: 'Deleted',
  DELETE_FAILED: 'Deletion failed',
};

export function SourceStatus({ source }: { source: HealthCheckSource }) {
  const { status, statusReason } = source;
  const label = LABELS[status] ?? status;
  if (isSourceChanging(source))
    return <StatusIndicator type="in-progress">{label}</StatusIndicator>;
  if (status.endsWith('_FAILED')) {
    return (
      <StatusIndicator type="error">
        {statusReason ? `${label}: ${statusReason}` : label}
      </StatusIndicator>
    );
  }
  return (
    <StatusIndicator type={status === 'CREATE_COMPLETED' ? 'success' : 'stopped'}>
      {label}
    </StatusIndicator>
  );
}
