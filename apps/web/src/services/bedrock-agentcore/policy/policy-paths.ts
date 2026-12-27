import { agentCorePaths, pathSegment } from '../agentcore-paths';

const ENGINE_PATTERN = `${agentCorePaths.policy}/:policyEngineId`;
const enginePath = (id: string) => `${agentCorePaths.policy}/${pathSegment(id)}`;
const policyPath = (engineId: string, policyId: string) =>
  `${enginePath(engineId)}/policies/${pathSegment(policyId)}`;

export const policyPaths = {
  list: agentCorePaths.policy,
  createEngine: `${agentCorePaths.policy}/create`,
  enginePattern: ENGINE_PATTERN,
  engine: enginePath,
  createPolicyPattern: `${ENGINE_PATTERN}/policies/create`,
  createPolicy: (engineId: string) => `${enginePath(engineId)}/policies/create`,
  policyPattern: `${ENGINE_PATTERN}/policies/:policyId`,
  policy: policyPath,
  editPolicyPattern: `${ENGINE_PATTERN}/policies/:policyId/edit`,
  editPolicy: (engineId: string, policyId: string) => `${policyPath(engineId, policyId)}/edit`,
} as const;
