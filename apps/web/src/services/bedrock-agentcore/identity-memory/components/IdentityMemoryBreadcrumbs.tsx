import type { Breadcrumb, RouteChromeProps } from '../../../types';
import { useBatchEvaluation, useMemory } from '../identity-memory-queries';

/** The crumb of the resource names it once it has loaded; the id shows until then. */
function withResourceCrumbText(
  items: readonly Breadcrumb[],
  index: number,
  text: string | undefined,
): Breadcrumb[] {
  if (!text) return [...items];
  return items.map((item, itemIndex) => (itemIndex === index ? { ...item, text } : item));
}

/** Memory > <name> (> Edit). */
export function MemoryBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data } = useMemory(params.memoryId ?? '');
  return render(withResourceCrumbText(defaultItems, 1, data?.name));
}

/** Evaluations > <name>. */
export function BatchEvaluationBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { data } = useBatchEvaluation(params.evaluationId ?? '');
  return render(withResourceCrumbText(defaultItems, 1, data?.name));
}
