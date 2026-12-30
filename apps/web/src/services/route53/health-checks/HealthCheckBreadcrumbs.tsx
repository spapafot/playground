import type { Breadcrumb, RouteChromeProps } from '../../types';
import { useHealthCheck } from '../health-checks-queries';
import { route53Paths } from '../route53-paths';
import { healthCheckName } from './health-check-format';

/** The breadcrumbs of the pages of a health check, with its name in place of its ID. */
export function HealthCheckBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { healthCheckId = '' } = params;
  const { data: check } = useHealthCheck(healthCheckId);
  const path = route53Paths.healthCheck(healthCheckId);
  return render(
    defaultItems.map((item) =>
      item.href === path && check ? { ...item, text: healthCheckName(check) } : item,
    ),
  );
}
