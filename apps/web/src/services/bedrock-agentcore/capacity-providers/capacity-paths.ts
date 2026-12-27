import { agentCorePaths, pathSegment } from '../agentcore-paths';

/** Names the capacity provider that the create form starts from. */
export const DUPLICATE_SEARCH_PARAM = 'duplicate';

const CREATE_PATH = `${agentCorePaths.capacityProviders}/create`;

export const capacityPaths = {
  list: agentCorePaths.capacityProviders,
  create: CREATE_PATH,
  duplicate: (id: string) => `${CREATE_PATH}?${DUPLICATE_SEARCH_PARAM}=${pathSegment(id)}`,
  providerPattern: `${agentCorePaths.capacityProviders}/:capacityProviderId`,
  provider: (id: string) => `${agentCorePaths.capacityProviders}/${pathSegment(id)}`,
} as const;
