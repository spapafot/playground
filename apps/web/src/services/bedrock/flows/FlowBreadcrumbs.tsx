import type { Breadcrumb, RouteChromeProps } from '../../types';
import { useFlow } from './flow-queries';

// The crumbs after "Amazon Bedrock": "Flows" > the flow > the page
const FLOW_CRUMB_INDEX = 1;

/** Swaps in the flow's name once loaded; the id shows until then. */
export function FlowBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data: flow } = useFlow(params.flowId ?? '');
  if (!flow) return render(defaultItems);
  return render(
    defaultItems.map((item, index) =>
      index === FLOW_CRUMB_INDEX ? { ...item, text: flow.name } : item,
    ),
  );
}
