import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import { agentCorePaths, externalPaths } from './agentcore-paths';

function link(text: string, href: string): SideNavigationProps.Link {
  return { type: 'link', text, href };
}

/**
 * The console's side navigation with only the items Playground builds, in console order. Left
 * out (see docs/screens/agentcore.md "Scope"): Observability, Web Search, Payments, Connections,
 * AWS Agent Registry and the external links.
 */
export function buildAgentCoreNavItems(): SideNavigationProps.Item[] {
  return [
    link('Overview', agentCorePaths.overview),
    link('Agents', agentCorePaths.agents),
    link('Playground', agentCorePaths.playground),
    {
      // The console's sections expand and collapse, with their items indented
      type: 'section',
      text: 'Tools',
      defaultExpanded: true,
      items: [
        link('Browser', agentCorePaths.browser),
        link('Code Interpreter', agentCorePaths.codeInterpreter),
        link('Knowledge Bases', agentCorePaths.knowledgeBases),
        link('Outbound Auth', agentCorePaths.outboundAuth),
      ],
    },
    {
      type: 'section',
      text: 'Resources',
      defaultExpanded: true,
      items: [
        link('Memory', agentCorePaths.memory),
        link('Evaluations', agentCorePaths.evaluations),
        link('Gateways', agentCorePaths.gateways),
        link('Policy', agentCorePaths.policy),
        link('Capacity providers', agentCorePaths.capacityProviders),
        link('Optimizations', agentCorePaths.optimizations),
      ],
    },
    { type: 'divider' },
    // Another service: a plain link by path, so the shell navigates inside Playground
    link('Amazon Bedrock', externalPaths.bedrockOverview),
  ];
}
