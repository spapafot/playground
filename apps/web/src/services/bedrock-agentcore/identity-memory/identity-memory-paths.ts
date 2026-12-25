import { agentCorePaths, externalPaths, pathSegment } from '../agentcore-paths';
import { withTab } from '../components/tab-param';

export type MemoryTabId = 'strategies' | 'events' | 'records' | 'tags';
export const MEMORY_TAB_IDS: readonly MemoryTabId[] = ['strategies', 'events', 'records', 'tags'];

const OAUTH_CLIENTS_PATH = `${agentCorePaths.outboundAuth}/oauth-clients`;
const BATCH_EVALUATIONS_PATH = `${agentCorePaths.evaluations}/batch-evaluations`;

/**
 * The identity-memory area's pages. "create" segments are registered before the parameter
 * routes; names and ids are one URL-encoded segment each.
 */
export const identityMemoryPaths = {
  outboundAuth: agentCorePaths.outboundAuth,
  addOAuthClient: `${OAUTH_CLIENTS_PATH}/create`,
  oauthClientPattern: `${OAUTH_CLIENTS_PATH}/:clientName`,
  oauthClient: (name: string) => `${OAUTH_CLIENTS_PATH}/${pathSegment(name)}`,
  editOAuthClientPattern: `${OAUTH_CLIENTS_PATH}/:clientName/edit`,
  editOAuthClient: (name: string) => `${OAUTH_CLIENTS_PATH}/${pathSegment(name)}/edit`,
  memory: agentCorePaths.memory,
  createMemory: `${agentCorePaths.memory}/create`,
  memoryDetailsPattern: `${agentCorePaths.memory}/:memoryId`,
  memoryDetails: (id: string, tab?: MemoryTabId) =>
    withTab(`${agentCorePaths.memory}/${pathSegment(id)}`, tab),
  editMemoryPattern: `${agentCorePaths.memory}/:memoryId/edit`,
  editMemory: (id: string) => `${agentCorePaths.memory}/${pathSegment(id)}/edit`,
  knowledgeBases: agentCorePaths.knowledgeBases,
  evaluations: agentCorePaths.evaluations,
  createBatchEvaluation: `${BATCH_EVALUATIONS_PATH}/create`,
  batchEvaluationPattern: `${BATCH_EVALUATIONS_PATH}/:evaluationId`,
  batchEvaluation: (id: string) => `${BATCH_EVALUATIONS_PATH}/${pathSegment(id)}`,
  /** Bedrock's pages, by path only. */
  bedrockKnowledgeBase: externalPaths.bedrockKnowledgeBase,
  bedrockCreateManagedKnowledgeBase: `${externalPaths.bedrockKnowledgeBases}/create-knowledge-base-managed`,
} as const;
