import StatusIndicator from '@cloudscape-design/components/status-indicator';

/** "Running" or "Stopped", as the metric stream list shows a stream's state. */
export function MetricStreamStatus({ state }: { state: string }) {
  if (state === 'running') return <StatusIndicator type="success">Running</StatusIndicator>;
  if (state === 'stopped') return <StatusIndicator type="stopped">Stopped</StatusIndicator>;
  return <>{state || '-'}</>;
}
