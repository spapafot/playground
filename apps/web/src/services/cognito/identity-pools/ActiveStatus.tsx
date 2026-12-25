import StatusIndicator from '@cloudscape-design/components/status-indicator';

export function ActiveStatus({ isActive }: { isActive: boolean }) {
  return isActive ? (
    <StatusIndicator>Active</StatusIndicator>
  ) : (
    <StatusIndicator type="stopped">Inactive</StatusIndicator>
  );
}
