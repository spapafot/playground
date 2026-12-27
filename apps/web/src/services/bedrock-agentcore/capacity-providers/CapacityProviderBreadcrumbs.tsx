import type { Breadcrumb, RouteChromeProps } from '../../types';
import { withCrumbNames } from '../components/crumb-names';
import { capacityPaths } from './capacity-paths';
import { useCapacityProvider } from './capacity-queries';

export function CapacityProviderBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const id = params.capacityProviderId ?? '';
  const { data } = useCapacityProvider(id);
  return render(withCrumbNames(defaultItems, { [capacityPaths.provider(id)]: data?.name }));
}
