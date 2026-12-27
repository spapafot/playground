export const AGENTCORE_BASE_PATH = '/bedrock-agentcore';

/**
 * The pages the side navigation links to. Each area keeps its own create, detail and edit paths
 * in its folder (<area>/<area>-paths.ts), built on these.
 */
export const agentCorePaths = {
  overview: `${AGENTCORE_BASE_PATH}/overview`,
  agents: `${AGENTCORE_BASE_PATH}/agents`,
  // The console's path: its Playground is about harnesses
  playground: `${AGENTCORE_BASE_PATH}/harnesses/playground`,
  browser: `${AGENTCORE_BASE_PATH}/browser`,
  codeInterpreter: `${AGENTCORE_BASE_PATH}/code-interpreter`,
  knowledgeBases: `${AGENTCORE_BASE_PATH}/knowledge-bases`,
  outboundAuth: `${AGENTCORE_BASE_PATH}/outbound-auth`,
  memory: `${AGENTCORE_BASE_PATH}/memory`,
  evaluations: `${AGENTCORE_BASE_PATH}/evaluations`,
  gateways: `${AGENTCORE_BASE_PATH}/gateways`,
  policy: `${AGENTCORE_BASE_PATH}/policy`,
  capacityProviders: `${AGENTCORE_BASE_PATH}/capacity-providers`,
  optimizations: `${AGENTCORE_BASE_PATH}/optimizations`,
} as const;

/** Other services' pages, linked by path only so no service imports another's code. */
export const externalPaths = {
  bedrockOverview: '/bedrock/overview',
  logGroup: (name: string) => `/cloudwatch/log-groups/${encodeURIComponent(name)}`,
  bedrockKnowledgeBases: '/bedrock/knowledge-bases',
  bedrockKnowledgeBase: (id: string) => `/bedrock/knowledge-bases/${encodeURIComponent(id)}`,
};

/** One URL segment for an id that can hold ":" or "/" (ARNs). */
export function pathSegment(value: string): string {
  return encodeURIComponent(value);
}
