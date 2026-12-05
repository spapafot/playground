import type { Breadcrumb, RouteChromeProps } from '../../../types';
import { usePolicy } from '../safeguards-queries';

// The crumbs after "Amazon Bedrock": "Automated Reasoning" > the policy > the form
const POLICY_CRUMB_INDEX = 1;

/** Swaps in the policy's name once loaded; the id shows until then. */
export function PolicyBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data: policy } = usePolicy(params.policyId ?? '');
  if (!policy) return render(defaultItems);
  return render(
    defaultItems.map((item, index) =>
      index === POLICY_CRUMB_INDEX ? { ...item, text: policy.name } : item,
    ),
  );
}
