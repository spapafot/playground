import type { Breadcrumb, RouteChromeProps } from '../../types';
import { withCrumbNames } from '../components/crumb-names';
import { optimizationsPaths } from './optimizations-paths';
import { useAbTest } from './optimizations-queries';

export function AbTestBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const id = params.abTestId ?? '';
  const { data } = useAbTest(id);
  return render(withCrumbNames(defaultItems, { [optimizationsPaths.abTest(id)]: data?.name }));
}
