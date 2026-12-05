import type { Breadcrumb, RouteChromeProps } from '../../../types';
import { runtimePaths } from '../runtime-paths';
import { useAgentRuntime } from '../runtime-queries';

/** The agent's crumb names the agent once it has loaded; the id shows until then. */
export function AgentBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const id = params.agentRuntimeId ?? '';
  const { data } = useAgentRuntime(id);
  const agentHref = runtimePaths.agent(id);
  if (!data) return render(defaultItems);
  return render(
    defaultItems.map((item) => (item.href === agentHref ? { ...item, text: data.name } : item)),
  );
}
