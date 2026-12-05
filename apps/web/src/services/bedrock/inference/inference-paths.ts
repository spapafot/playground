import { bedrockPaths, pathSegment } from '../bedrock-paths';

export const TAB_SEARCH_PARAM = 'tab';

export type ProfileTabId = 'system' | 'application';
export type RouterTabId = 'configured' | 'default';

export const PROFILE_TAB_IDS: readonly ProfileTabId[] = ['system', 'application'];
export const ROUTER_TAB_IDS: readonly RouterTabId[] = ['configured', 'default'];

function withTab(path: string, tab: string | undefined): string {
  return tab ? `${path}?${TAB_SEARCH_PARAM}=${tab}` : path;
}

/**
 * The inference area's pages. "create" is registered before the parameter routes. Profile ids
 * (us.anthropic...:0) and router ARNs hold ":" or "/", so each is one URL-encoded segment.
 */
export const inferencePaths = {
  profiles: (tab?: ProfileTabId) => withTab(bedrockPaths.inferenceProfiles, tab),
  createProfile: `${bedrockPaths.inferenceProfiles}/create`,
  profilePattern: `${bedrockPaths.inferenceProfiles}/:profileId`,
  profile: (id: string) => `${bedrockPaths.inferenceProfiles}/${pathSegment(id)}`,
  routers: (tab?: RouterTabId) => withTab(bedrockPaths.promptRouters, tab),
  createRouter: `${bedrockPaths.promptRouters}/create`,
  routerPattern: `${bedrockPaths.promptRouters}/:routerArn`,
  router: (arn: string) => `${bedrockPaths.promptRouters}/${pathSegment(arn)}`,
  batchJobs: bedrockPaths.batchInference,
  createBatchJob: `${bedrockPaths.batchInference}/create`,
  batchJobPattern: `${bedrockPaths.batchInference}/:jobId`,
  batchJob: (id: string) => `${bedrockPaths.batchInference}/${pathSegment(id)}`,
};

export function readTab<Tab extends string>(
  searchParams: URLSearchParams,
  tabs: readonly Tab[],
): Tab {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return tabs.find((candidate) => candidate === tab) ?? (tabs[0] as Tab);
}
