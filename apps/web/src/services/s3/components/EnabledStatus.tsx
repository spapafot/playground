import StatusIndicator from '@cloudscape-design/components/status-indicator';

/** "Enabled" or "Disabled" in the tables of named configurations. */
export function EnabledStatus({ enabled }: { enabled: boolean }) {
  return (
    <StatusIndicator type={enabled ? 'success' : 'stopped'}>
      {enabled ? 'Enabled' : 'Disabled'}
    </StatusIndicator>
  );
}
