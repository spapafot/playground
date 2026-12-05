import type { Breadcrumb, RouteChromeProps } from '../../../types';
import { useCustomizationJob, useCustomModel } from '../customization-queries';

/** The last crumb names the resource once it has loaded; the ARN's id shows until then. */
function withLastCrumbText(items: readonly Breadcrumb[], text: string | undefined): Breadcrumb[] {
  if (!text) return [...items];
  return items.map((item, index) => (index === items.length - 1 ? { ...item, text } : item));
}

export function CustomModelBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { data } = useCustomModel(params.modelArn ?? '');
  return render(withLastCrumbText(defaultItems, data?.name));
}

export function CustomizationJobBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { data } = useCustomizationJob(params.jobArn ?? '');
  return render(withLastCrumbText(defaultItems, data?.name));
}
