import type { SideNavigationProps } from '@cloudscape-design/components/side-navigation';

import { bedrockPaths, externalPaths } from './bedrock-paths';

function link(text: string, href: string): SideNavigationProps.Link {
  return { type: 'link', text, href };
}

/**
 * The console's side navigation with only the items Playground builds, in console order. Left
 * out (see docs/screens/bedrock.md "Scope"): Quickstart, API keys, the Labs section (Quotas,
 * Compare models), Imported models, Marketplace model deployments, Advanced Prompt Optimization,
 * Agents (classic), Model access, and the external links.
 */
export function buildBedrockNavItems(): SideNavigationProps.Item[] {
  return [
    {
      type: 'section-group',
      title: 'Discover',
      items: [
        link('Overview', bedrockPaths.overview),
        link('Model catalog', bedrockPaths.modelCatalog),
      ],
    },
    {
      type: 'section-group',
      title: 'Test',
      items: [
        link('Playground', bedrockPaths.playground),
        link('Tokenizer', bedrockPaths.tokenizer),
      ],
    },
    {
      type: 'section-group',
      title: 'Infer',
      items: [
        link('Inference profiles', bedrockPaths.inferenceProfiles),
        link('Batch inference', bedrockPaths.batchInference),
        link('Provisioned Throughput', bedrockPaths.provisionedThroughput),
      ],
    },
    {
      type: 'section-group',
      title: 'Tune',
      items: [
        link('Custom models', bedrockPaths.customModels),
        link('Prompt router models', bedrockPaths.promptRouters),
      ],
    },
    {
      type: 'section-group',
      title: 'Build',
      items: [
        // Another service: a plain link by path, so the shell navigates inside Playground
        link('AgentCore', externalPaths.agentCoreOverview),
        link('Knowledge Bases (KB)', bedrockPaths.knowledgeBases),
        link('Flows', bedrockPaths.flows),
        link('Automated Reasoning', bedrockPaths.automatedReasoning),
        link('Guardrails', bedrockPaths.guardrails),
        link('Prompt Management', bedrockPaths.promptManagement),
        link('Data Automation', bedrockPaths.dataAutomation),
      ],
    },
    {
      type: 'section-group',
      title: 'Assess',
      items: [link('Evaluations', bedrockPaths.evaluations)],
    },
    {
      type: 'section-group',
      title: 'Configure and learn',
      items: [link('Settings', bedrockPaths.settings)],
    },
  ];
}
