import { agentCorePaths, pathSegment } from '../agentcore-paths';

export const VERSION_SEARCH_PARAM = 'version';

/**
 * The runtime area's pages. "create" is registered before the agent id. Runtime ids hold only
 * letters, digits, "_" and "-", but are encoded like every other id.
 */
export const runtimePaths = {
  overview: agentCorePaths.overview,
  agents: agentCorePaths.agents,
  deployAgent: `${agentCorePaths.agents}/create`,
  agentPattern: `${agentCorePaths.agents}/:agentRuntimeId`,
  /** An older version is kept in ?version=, so it can be linked. */
  agent: (id: string, version?: string) =>
    `${agentCorePaths.agents}/${pathSegment(id)}${version ? `?${VERSION_SEARCH_PARAM}=${version}` : ''}`,
  testAgentPattern: `${agentCorePaths.agents}/:agentRuntimeId/test`,
  testAgent: (id: string) => `${agentCorePaths.agents}/${pathSegment(id)}/test`,
  updateAgentPattern: `${agentCorePaths.agents}/:agentRuntimeId/update`,
  updateAgent: (id: string) => `${agentCorePaths.agents}/${pathSegment(id)}/update`,
};
