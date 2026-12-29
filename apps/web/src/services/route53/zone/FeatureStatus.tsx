import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

/** "ENABLING_HOSTED_ZONE_LOCKED" becomes "Enabling hosted zone locked". */
function toText(status: string): string {
  const words = status.replace(/_/g, ' ').toLowerCase();
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

function typeOf(status: string): StatusIndicatorProps.Type {
  if (/FAIL|ACTION_NEEDED/.test(status)) return 'error';
  if (/^(ENABLED|ACTIVE|SIGNING)$/.test(status)) return 'success';
  if (/ING(_|$)/.test(status) && status !== 'NOT_SIGNING') return 'in-progress';
  return 'stopped';
}

/** A state of Route 53 with its symbol. */
export function FeatureStatus({ status }: { status: string }) {
  return <StatusIndicator type={typeOf(status)}>{toText(status)}</StatusIndicator>;
}
