import Alert from '@cloudscape-design/components/alert';

/** On the purchase form and the details page. */
export function NoCapacityAlert() {
  return (
    <Alert type="info">
      The emulator stores a Provisioned Throughput but gives it no capacity: a model call with its
      ARN is refused. Nothing is billed.
    </Alert>
  );
}
