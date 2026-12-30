import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import type { HealthStatus } from '../route53-types';
import './health-checks.css';

const HEALTHY_VALUE = 1;

/** The status of the newest minute. */
export function CurrentStatus({ status }: { status: HealthStatus | undefined }) {
  if (!status || status.isHealthy === null) {
    return <StatusIndicator type="pending">Unknown</StatusIndicator>;
  }
  return status.isHealthy ? (
    <StatusIndicator>Healthy</StatusIndicator>
  ) : (
    <StatusIndicator type="error">Unhealthy</StatusIndicator>
  );
}

export function StateIndicator({ isDisabled }: { isDisabled: boolean }) {
  return isDisabled ? (
    <StatusIndicator type="stopped">Disabled</StatusIndicator>
  ) : (
    <StatusIndicator>Enabled</StatusIndicator>
  );
}

/** A bar for each half hour that has datapoints, the oldest first. Built without a capture. */
export function StatusHistory({ status }: { status: HealthStatus | undefined }) {
  const history = status?.history ?? [];
  if (history.length === 0) return EMPTY_VALUE;
  const healthyCount = history.filter(({ value }) => value === HEALTHY_VALUE).length;
  return (
    <span
      className="pg-r53-status-history"
      role="img"
      aria-label={`Healthy in ${healthyCount} of ${history.length} half hours`}
    >
      {history.map(({ timestamp, value }) => (
        <span
          key={timestamp}
          className={value === HEALTHY_VALUE ? 'pg-r53-status-healthy' : 'pg-r53-status-unhealthy'}
        />
      ))}
    </span>
  );
}
