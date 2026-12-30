import type { Breadcrumb, RouteChromeProps } from '../../types';
import { cloudFrontPaths } from '../cloudfront-paths';
import { useAccessControl } from '../cloudfront-queries';

/** With the name of the control in place of its ID. */
export function AccessControlBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { accessControlId = '' } = params;
  const { data } = useAccessControl(accessControlId);
  const href = cloudFrontPaths.accessControl(accessControlId);
  return render(
    defaultItems.map((item) => (item.href === href && data ? { ...item, text: data.name } : item)),
  );
}
