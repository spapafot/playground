import type { Breadcrumb, RouteChromeProps } from '../../types';
import { withCrumbNames } from '../components/crumb-names';
import { consentPortalPaths } from './consent-portals-paths';
import { useConsentPortal } from './consent-portals-queries';

export function ConsentPortalBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const id = params.portalId ?? '';
  const { data } = useConsentPortal(id);
  return render(withCrumbNames(defaultItems, { [consentPortalPaths.portal(id)]: data?.name }));
}
