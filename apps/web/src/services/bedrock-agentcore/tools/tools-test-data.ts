import { API_BASE_PATH } from '../../../api/client';
import { toolsApiPaths } from './tools-api';
import type {
  Browser,
  BrowserProfile,
  BrowserSummary,
  CodeInterpreter,
  ConfigurationBundle,
  ConfigurationBundleVersion,
  Gateway,
  Target,
  TargetSummary,
} from './tools-types';

export const ACCOUNT_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000';
export const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-agentcore-tools-role';
export const CREATED_AT = '2026-11-20T20:53:10.902Z';
export const BROWSER_ID = 'lc_agentcore_tools_browser-a1b2c3d4e5';
export const PROFILE_ID = 'lc_agentcore_tools_profile-a1b2c3d4e5';
export const GATEWAY_ID = 'lc-agentcore-tools-gw-a1b2c3d4e5';
export const LAMBDA_TARGET_ID = 'lambda0001';
export const MCP_TARGET_ID = 'mcpserver1';
export const BUNDLE_ID = 'lc_agentcore_tools_bundle-a1b2c3d4e5';
export const VERSION_ID = '5b8e11bf-7fa3-4714-9ff2-da4724d77ae4';
export const LAMBDA_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-agentcore-tools-fn';

/** The tools API paths as the fetch stub sees them. */
export const API = {
  browsers: API_BASE_PATH + toolsApiPaths.browsers,
  browser: (id: string) => API_BASE_PATH + toolsApiPaths.browser(id),
  profiles: API_BASE_PATH + toolsApiPaths.browserProfiles,
  profile: (id: string) => API_BASE_PATH + toolsApiPaths.browserProfile(id),
  codeInterpreter: (id: string) => API_BASE_PATH + toolsApiPaths.codeInterpreter(id),
  gateways: API_BASE_PATH + toolsApiPaths.gateways,
  gateway: (id: string) => API_BASE_PATH + toolsApiPaths.gateway(id),
  targets: (gatewayId: string) => API_BASE_PATH + toolsApiPaths.targets(gatewayId),
  target: (gatewayId: string, targetId: string) =>
    API_BASE_PATH + toolsApiPaths.target(gatewayId, targetId),
  synchronize: (gatewayId: string) => API_BASE_PATH + toolsApiPaths.synchronize(gatewayId),
  bundles: API_BASE_PATH + toolsApiPaths.bundles,
  bundle: (id: string) => API_BASE_PATH + toolsApiPaths.bundle(id),
  bundleVersions: (id: string) => API_BASE_PATH + toolsApiPaths.bundleVersions(id),
  bundleVersion: (id: string, versionId: string) =>
    API_BASE_PATH + toolsApiPaths.bundleVersion(id, versionId),
  /** The tags of any AgentCore resource. */
  readTags: (arn: string) =>
    `${API_BASE_PATH}/bedrock-agentcore/tags?${new URLSearchParams({ arn }).toString()}`,
  serviceRoles: `${API_BASE_PATH}/bedrock-agentcore/service-roles`,
  s3Buckets: `${API_BASE_PATH}/bedrock-agentcore/s3-buckets`,
};

export const SERVICE_ROLES = {
  roles: [
    {
      name: 'lc-agentcore-tools-role',
      arn: ROLE_ARN,
      servicePrincipals: ['bedrock-agentcore.amazonaws.com'],
      createdAt: CREATED_AT,
    },
  ],
};

export const BUILT_IN_BROWSER: BrowserSummary = {
  id: 'aws.browser.v1',
  arn: `${ACCOUNT_ARN}:browser/aws.browser.v1`,
  name: 'aws_browser_v1',
  description: null,
  status: 'READY',
  builtIn: true,
  createdAt: '2026-11-20T16:13:37.493Z',
  lastUpdatedAt: '2026-11-20T16:13:37.493Z',
};

export function customBrowser(overrides: Partial<Browser> = {}): Browser {
  return {
    id: BROWSER_ID,
    arn: `${ACCOUNT_ARN}:browser-custom/${BROWSER_ID}`,
    name: 'lc_agentcore_tools_browser',
    description: 'Research browser',
    status: 'READY',
    builtIn: false,
    createdAt: CREATED_AT,
    lastUpdatedAt: CREATED_AT,
    networkMode: 'PUBLIC',
    executionRoleArn: ROLE_ARN,
    recording: { enabled: true, bucket: 'lc-recordings', prefix: 'sessions/' },
    ...overrides,
  };
}

export const PROFILE: BrowserProfile = {
  id: PROFILE_ID,
  arn: `${ACCOUNT_ARN}:browser-profile/${PROFILE_ID}`,
  name: 'lc_agentcore_tools_profile',
  description: 'Signed in',
  status: 'READY',
  createdAt: CREATED_AT,
  lastUpdatedAt: CREATED_AT,
};

export const BUILT_IN_CODE_INTERPRETER: CodeInterpreter = {
  id: 'aws.codeinterpreter.v1',
  arn: `${ACCOUNT_ARN}:code-interpreter/aws.codeinterpreter.v1`,
  name: 'aws_codeinterpreter_v1',
  description: null,
  status: 'READY',
  builtIn: true,
  networkMode: 'SANDBOX',
  executionRoleArn: null,
  createdAt: '2026-11-20T16:13:37.492Z',
  lastUpdatedAt: '2026-11-20T16:13:37.492Z',
};

export function gateway(overrides: Partial<Gateway> = {}): Gateway {
  return {
    id: GATEWAY_ID,
    arn: `${ACCOUNT_ARN}:gateway/${GATEWAY_ID}`,
    name: 'lc-agentcore-tools-gw',
    description: 'Weather tools',
    status: 'READY',
    authorizerType: 'AWS_IAM',
    protocolType: 'MCP',
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    url: `https://127.0.0.1:9297/_aws/bedrock-agentcore-gateway/${GATEWAY_ID}/mcp`,
    statusReasons: [],
    roleArn: ROLE_ARN,
    jwt: null,
    policyEngine: null,
    ...overrides,
  };
}

export function targetSummary(overrides: Partial<TargetSummary> = {}): TargetSummary {
  return {
    id: LAMBDA_TARGET_ID,
    name: 'lc-agentcore-tools-lambda',
    description: null,
    status: 'READY',
    targetType: 'LAMBDA',
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    lastSynchronizedAt: null,
    ...overrides,
  };
}

export const TOOL_SCHEMA = [
  {
    name: 'get_weather',
    description: 'Weather for a city',
    inputSchema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] },
  },
];

export function lambdaTarget(overrides: Partial<Target> = {}): Target {
  return {
    ...targetSummary(),
    gatewayArn: `${ACCOUNT_ARN}:gateway/${GATEWAY_ID}`,
    statusReasons: [],
    configuration: {
      type: 'LAMBDA',
      lambdaArn: LAMBDA_ARN,
      toolSchema: TOOL_SCHEMA,
      openApiSchema: null,
      endpoint: null,
    },
    outboundAuth: [
      {
        type: 'GATEWAY_IAM_ROLE',
        iamService: null,
        providerArn: null,
        scopes: [],
        grantType: null,
        location: null,
        parameterName: null,
        prefix: null,
      },
    ],
    ...overrides,
  };
}

export const COMPONENT_ID = `${ACCOUNT_ARN}:gateway/${GATEWAY_ID}`;

export function bundle(overrides: Partial<ConfigurationBundle> = {}): ConfigurationBundle {
  return {
    id: BUNDLE_ID,
    arn: `${ACCOUNT_ARN}:configuration-bundle/${BUNDLE_ID}`,
    name: 'lc_agentcore_tools_bundle',
    description: null,
    createdAt: CREATED_AT,
    versionId: VERSION_ID,
    components: [{ id: COMPONENT_ID, configuration: '{"model":"fast"}' }],
    updatedAt: CREATED_AT,
    lineage: {
      branchName: 'mainline',
      commitMessage: 'First version',
      parentVersionIds: [],
      createdByName: null,
      createdByArn: null,
    },
    ...overrides,
  };
}

export function bundleVersion(): ConfigurationBundleVersion {
  return {
    bundleId: BUNDLE_ID,
    versionId: VERSION_ID,
    components: bundle().components,
    versionCreatedAt: CREATED_AT,
    lineage: bundle().lineage,
  };
}
