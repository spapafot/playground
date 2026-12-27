import { agentCorePaths, pathSegment } from '../agentcore-paths';

const API_KEYS_PATH = `${agentCorePaths.outboundAuth}/api-keys`;
const IDENTITIES_PATH = `${agentCorePaths.outboundAuth}/workload-identities`;

/** The pages of API keys and workload identities, all reached from Outbound Auth. */
export const identityPaths = {
  outboundAuth: agentCorePaths.outboundAuth,
  addApiKey: `${API_KEYS_PATH}/create`,
  apiKeyPattern: `${API_KEYS_PATH}/:apiKeyName`,
  apiKey: (name: string) => `${API_KEYS_PATH}/${pathSegment(name)}`,
  editApiKeyPattern: `${API_KEYS_PATH}/:apiKeyName/edit`,
  editApiKey: (name: string) => `${API_KEYS_PATH}/${pathSegment(name)}/edit`,
  createWorkloadIdentity: `${IDENTITIES_PATH}/create`,
  workloadIdentityPattern: `${IDENTITIES_PATH}/:identityName`,
  workloadIdentity: (name: string) => `${IDENTITIES_PATH}/${pathSegment(name)}`,
} as const;
