import type { Breadcrumb, RouteChromeProps } from '../../types';
import { harnessPaths } from './harness-paths';
import { useHarness } from './harness-queries';

/** The harness's crumb names the harness once it has loaded; the id shows until then. */
export function HarnessBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const id = params.harnessId ?? '';
  const { data } = useHarness(id);
  const harnessHref = harnessPaths.harness(id);
  return render(
    defaultItems.map((item) =>
      data && item.href === harnessHref ? { ...item, text: data.name } : item,
    ),
  );
}
