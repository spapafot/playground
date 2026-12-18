import Alert from '@cloudscape-design/components/alert';

/** Says why a "dashboard" has no charts. */
export function NoMetricsAlert() {
  return (
    <Alert type="info">
      The emulator stores dashboard configurations but records no storage metrics. Dashboards
      therefore show no charts, and nothing is exported or published.
    </Alert>
  );
}
