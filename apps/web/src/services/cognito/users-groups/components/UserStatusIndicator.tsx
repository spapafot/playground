import StatusIndicator from '@cloudscape-design/components/status-indicator';

/** The users table's "Status" column: whether the user can sign in at all. */
export function UserStatusIndicator({ enabled }: { enabled: boolean }) {
  return enabled ? (
    <StatusIndicator type="success">Enabled</StatusIndicator>
  ) : (
    <StatusIndicator type="stopped">Disabled</StatusIndicator>
  );
}
