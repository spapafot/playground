import Alert from '@cloudscape-design/components/alert';

/** The emulator keeps the rules without applying them, which nothing on the pages would show. */
export function RulesNotFilteredAlert() {
  return (
    <Alert type="info">
      The emulator stores network ACL rules, but it does not filter traffic with them. Use security
      groups to block traffic between instances.
    </Alert>
  );
}
