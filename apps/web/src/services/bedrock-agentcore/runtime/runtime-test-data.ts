import { DEFAULT_UPLOAD_SETTINGS, toUploadSettings } from '../../s3/upload/upload-settings';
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

/** Where the form puts the file of an agent, when `crypto.randomUUID` answers `folder`. */
export function uploadRoute(agentName: string, folder: string, fileName: string): string {
  const key = encodeURIComponent(`${agentName}/${folder}/${fileName}`);
  const settings = encodeURIComponent(JSON.stringify(toUploadSettings(DEFAULT_UPLOAD_SETTINGS)));
  return `/api/s3/buckets/lc-data/object?key=${key}&settings=${settings}`;
}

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
  harnesses: `${API_ROOT}/harnesses`,
  capacityProviders: `${API_ROOT}/capacity-providers`,
  gateways: `${API_ROOT}/gateways`,
  buckets: `${API_ROOT}/s3-buckets`,
};

export const SUBNET_ID = 'subnet-0a';
export const SECURITY_GROUP_ID = 'sg-0a';

/** What the pickers of the VPC fields read. */
export const NETWORK_ROUTES = {
  '/api/ec2/network/vpcs': {
    body: { vpcs: [{ vpcId: 'vpc-a', name: 'main', cidrBlock: '10.0.0.0/16', isDefault: false }] },
  },
  '/api/ec2/network/subnets': {
    body: {
      subnets: [
        {
          subnetId: SUBNET_ID,
          name: null,
          vpcId: 'vpc-a',
          availabilityZone: 'us-east-1a',
          cidrBlock: '10.0.0.0/24',
        },
      ],
    },
  },
  '/api/ec2/network/security-groups': {
    body: { securityGroups: [{ groupId: SECURITY_GROUP_ID, groupName: 'web', vpcId: 'vpc-a' }] },
  },
};

export const CODE = {
  bucket: 'lc-code',
  key: 'agents/agent.zip',
  versionId: null,
  runtime: 'PYTHON_3_13',
  entryPoint: ['main.py'],
};

export const JWT = {
  discoveryUrl: 'https://idp.example.com/.well-known/openid-configuration',
  allowedAudiences: [],
  allowedClients: ['app'],
  allowedScopes: [],
  customClaims: [{ name: 'team', valueType: 'STRING', operator: 'EQUALS', values: ['support'] }],
  allowedGateways: [],
  advertisedScopeMapping: {},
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
    platformVersion: 'V1',
    serverProtocol: 'MCP',
    serverPort: null,
    serverPath: null,
    allowedPorts: [],
    fileSystems: [],
    jwt: null,
    environmentVariables: { MODEL: 'haiku' },
    workloadIdentityArn:
      'arn:aws:bedrock-agentcore:us-east-1:000000000000:workload-identity-directory/default/workload-identity/x',
    idleSessionTimeoutSeconds: 900,
    maxLifetimeSeconds: 28800,
    capacityProviderArn: null,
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
