import type { AgentRuntime, AgentRuntimeEndpoint, AgentRuntimeSummary } from './runtime-types';

const API_ROOT = '/api/bedrock-agentcore';

export const RUNTIME_NAME = 'lc_agentcore_runtime_agent';
export const RUNTIME_ID = `${RUNTIME_NAME}-gbg23dp0qt`;
export const RUNTIME_ARN = `arn:aws:bedrock-agentcore:us-east-1:000000000000:runtime/${RUNTIME_ID}`;
export const ROLE_NAME = 'lc-agentcore-runtime-role';
export const ROLE_ARN = `arn:aws:iam::000000000000:role/${ROLE_NAME}`;
export const IMAGE_URI = '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-agentcore-runtime-app:v1';
export const IMAGE_URI_V2 =
  '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-agentcore-runtime-app:v2';
export const ENDPOINT_NAME = 'lc_agentcore_runtime_live';
const CREATED_AT = '2026-11-20T20:53:43.809Z';

export const API = {
  runtimes: `${API_ROOT}/agent-runtimes`,
  runtime: (id: string) => `${API_ROOT}/agent-runtimes/${encodeURIComponent(id)}`,
  version: (id: string, version: string) =>
    `${API_ROOT}/agent-runtimes/${encodeURIComponent(id)}?version=${version}`,
  versions: (id: string) => `${API_ROOT}/agent-runtimes/${encodeURIComponent(id)}/versions`,
  endpoints: (id: string) => `${API_ROOT}/agent-runtimes/${encodeURIComponent(id)}/endpoints`,
  endpoint: (id: string, name: string) =>
    `${API_ROOT}/agent-runtimes/${encodeURIComponent(id)}/endpoints/${encodeURIComponent(name)}`,
  containerImages: `${API_ROOT}/container-images`,
  serviceRoles: `${API_ROOT}/service-roles`,
};

export const SERVICE_ROLES = {
  roles: [
    {
      name: ROLE_NAME,
      arn: ROLE_ARN,
      servicePrincipals: ['bedrock-agentcore.amazonaws.com'],
      createdAt: CREATED_AT,
    },
  ],
};

export const CONTAINER_IMAGES = {
  images: [
    {
      repositoryName: 'lc-agentcore-runtime-app',
      tag: 'v2',
      uri: IMAGE_URI_V2,
      pushedAt: CREATED_AT,
    },
  ],
};

export function createSummary(overrides: Partial<AgentRuntimeSummary> = {}): AgentRuntimeSummary {
  return {
    id: RUNTIME_ID,
    arn: RUNTIME_ARN,
    name: RUNTIME_NAME,
    version: '2',
    description: 'Answers questions',
    status: 'READY',
    updatedAt: CREATED_AT,
    ...overrides,
  };
}

export function createRuntime(overrides: Partial<AgentRuntime> = {}): AgentRuntime {
  return {
    ...createSummary(),
    createdAt: CREATED_AT,
    failureReason: null,
    roleArn: ROLE_ARN,
    containerUri: IMAGE_URI_V2,
    code: null,
    networkMode: 'PUBLIC',
    vpc: null,
    serverProtocol: 'MCP',
    environmentVariables: { MODEL: 'haiku' },
    workloadIdentityArn:
      'arn:aws:bedrock-agentcore:us-east-1:000000000000:workload-identity-directory/default/workload-identity/x',
    idleSessionTimeoutSeconds: 900,
    maxLifetimeSeconds: 28800,
    ...overrides,
  };
}

export function createEndpoint(
  overrides: Partial<AgentRuntimeEndpoint> = {},
): AgentRuntimeEndpoint {
  return {
    id: `${ENDPOINT_NAME}-6aiodoc1pk`,
    name: ENDPOINT_NAME,
    arn: `${RUNTIME_ARN}/runtime-endpoint/${ENDPOINT_NAME}`,
    status: 'READY',
    liveVersion: '1',
    targetVersion: '1',
    description: 'Pinned to the first version',
    failureReason: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}

export function createDefaultEndpoint(): AgentRuntimeEndpoint {
  return createEndpoint({
    id: 'DEFAULT-wdws4mea02',
    name: 'DEFAULT',
    arn: `${RUNTIME_ARN}/runtime-endpoint/DEFAULT`,
    liveVersion: '2',
    targetVersion: '2',
    description: null,
  });
}
