import Alert from '@cloudscape-design/components/alert';

export function PublicParameterAlert() {
  return (
    <Alert type="info">
      This is a public parameter. AWS maintains it, so you can read it but not change it.
    </Alert>
  );
}
