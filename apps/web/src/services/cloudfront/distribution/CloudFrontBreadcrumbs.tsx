import type { Breadcrumb, RouteChromeProps } from '../../types';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useAccessControl, useDistribution } from '../cloudfront-queries';

function withName(items: readonly Breadcrumb[], href: string, name: string | null | undefined) {
  return items.map((item) => (item.href === href && name ? { ...item, text: name } : item));
}

/** The breadcrumbs of the pages inside a distribution, with its name in place of its ID. */
export function DistributionBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { distributionId = '' } = params;
  const { data } = useDistribution(distributionId);
  return render(withName(defaultItems, cloudFrontPaths.distribution(distributionId), data?.name));
}

export function AccessControlBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { accessControlId = '' } = params;
  const { data } = useAccessControl(accessControlId);
  return render(withName(defaultItems, cloudFrontPaths.accessControl(accessControlId), data?.name));
}
