import type { Breadcrumb } from '../../types';

/** Names the crumbs of resources by their page. The ID shows until the name has loaded. */
export function withCrumbNames(
  items: readonly Breadcrumb[],
  names: Record<string, string | undefined>,
): Breadcrumb[] {
  return items.map((item) => ({ ...item, text: names[item.href] ?? item.text }));
}
