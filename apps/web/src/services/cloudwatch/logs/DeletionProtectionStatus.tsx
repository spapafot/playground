import StatusIndicator from '@cloudscape-design/components/status-indicator';

/** "Off" with the stopped icon, as the console shows it; "On" with the success icon. */
export function DeletionProtectionStatus({ enabled }: { enabled: boolean }) {
  return enabled ? (
    <StatusIndicator type="success">On</StatusIndicator>
  ) : (
    <StatusIndicator type="stopped">Off</StatusIndicator>
  );
}
