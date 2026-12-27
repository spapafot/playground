export const BEDROCK_BASE_PATH = '/bedrock';

/**
 * The pages the side navigation links to. Each area keeps its own create, detail and edit paths
 * in its folder (<area>/<area>-paths.ts), built on these.
 */
export const bedrockPaths = {
  overview: `${BEDROCK_BASE_PATH}/overview`,
  modelCatalog: `${BEDROCK_BASE_PATH}/model-catalog`,
  playground: `${BEDROCK_BASE_PATH}/playground`,
  tokenizer: `${BEDROCK_BASE_PATH}/tokenizer`,
  inferenceProfiles: `${BEDROCK_BASE_PATH}/inference-profiles`,
  batchInference: `${BEDROCK_BASE_PATH}/batch-inference`,
  provisionedThroughput: `${BEDROCK_BASE_PATH}/provisioned-throughput`,
  customModels: `${BEDROCK_BASE_PATH}/custom-models`,
  promptRouters: `${BEDROCK_BASE_PATH}/prompt-routers`,
  knowledgeBases: `${BEDROCK_BASE_PATH}/knowledge-bases`,
  flows: `${BEDROCK_BASE_PATH}/flows`,
  automatedReasoning: `${BEDROCK_BASE_PATH}/automated-reasoning`,
  guardrails: `${BEDROCK_BASE_PATH}/guardrails`,
  promptManagement: `${BEDROCK_BASE_PATH}/prompt-management`,
  dataAutomation: `${BEDROCK_BASE_PATH}/data-automation`,
  evaluations: `${BEDROCK_BASE_PATH}/evaluations`,
  settings: `${BEDROCK_BASE_PATH}/settings`,
} as const;

/** Other services' pages, linked by path only so no service imports another's code. */
export const externalPaths = {
  agentCoreOverview: '/bedrock-agentcore/overview',
};

/** One URL segment for an id that can hold ":" or "/" (model ids, ARNs). */
export function pathSegment(value: string): string {
  return encodeURIComponent(value);
}

const TAB_SEARCH_PARAM = 'tab';

/** A page with one of its tabs open, so that the tab can be linked. */
export function withTab(path: string, tab: string | undefined): string {
  return tab ? `${path}?${TAB_SEARCH_PARAM}=${tab}` : path;
}

/** The tab that the address asks for, or the first one. */
export function readTab<Tab extends string>(
  searchParams: URLSearchParams,
  tabs: readonly [Tab, ...Tab[]],
): Tab {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return tabs.find((candidate) => candidate === tab) ?? tabs[0];
}
