import { bedrockPaths, pathSegment, withTab } from '../bedrock-paths';

export const PROFILE_TAB_IDS = ['system', 'application'] as const;
export type ProfileTabId = (typeof PROFILE_TAB_IDS)[number];

export const ROUTER_TAB_IDS = ['configured', 'default'] as const;
export type RouterTabId = (typeof ROUTER_TAB_IDS)[number];

/**
 * The inference area's pages. "create" and "purchase" are registered before the parameter routes. Profile ids
 * (us.anthropic...:0) and ARNs hold ":" or "/", so each is one URL-encoded segment.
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
  throughputs: bedrockPaths.provisionedThroughput,
  purchaseThroughput: `${bedrockPaths.provisionedThroughput}/purchase`,
  throughputPattern: `${bedrockPaths.provisionedThroughput}/:throughputArn`,
  throughput: (arn: string) => `${bedrockPaths.provisionedThroughput}/${pathSegment(arn)}`,
};
