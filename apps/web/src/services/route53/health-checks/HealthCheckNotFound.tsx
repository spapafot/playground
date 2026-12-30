import { NotFoundState } from '../../../components/NotFoundState';
import { route53Paths } from '../route53-paths';

export function HealthCheckNotFound({ healthCheckId }: { healthCheckId: string }) {
  return (
    <NotFoundState
      title="Health check not found"
      message={`The health check ${healthCheckId} does not exist.`}
      backHref={route53Paths.healthChecks}
      backText="Go to Health checks"
    />
  );
}
