import type { Breadcrumb, RouteChromeProps } from '../../types';
import { withCrumbNames } from '../components/crumb-names';
import { harnessPaths } from './harness-paths';
import { useHarness } from './harness-queries';

export function HarnessBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const id = params.harnessId ?? '';
  const { data } = useHarness(id);
  return render(withCrumbNames(defaultItems, { [harnessPaths.harness(id)]: data?.name }));
}
