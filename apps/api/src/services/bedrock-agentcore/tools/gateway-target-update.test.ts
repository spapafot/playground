import {
  BedrockAgentCoreControlClient,
  GetGatewayTargetCommand,
  type GetGatewayTargetCommandOutput,
  type TargetConfiguration,
  UpdateGatewayTargetCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createToolsRoutes } from './routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const routes = withApiErrors(createToolsRoutes(createTestAgentCoreContext()));

const ACCOUNT_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000';
const LAMBDA_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-old';
const NEW_LAMBDA_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-new';
const PROVIDER_ARN = `${ACCOUNT_ARN}:token-vault/default/oauth2credentialprovider/lc`;
const TARGET_PATH = '/gateways/lc-gw/targets/tgt0000001';
const OPENED_AT = new Date('2026-12-20T10:00:00Z');

const TOOL_SCHEMA = [
  { name: 'get_weather', description: 'Weather', inputSchema: { type: 'object' as const } },
];
const LAMBDA_CONFIGURATION: TargetConfiguration = {
  mcp: { lambda: { lambdaArn: LAMBDA_ARN, toolSchema: { inlinePayload: TOOL_SCHEMA } } },
};
const OAUTH = {
  credentialProviderType: 'OAUTH' as const,
  credentialProvider: {
    oauthCredentialProvider: {
      providerArn: PROVIDER_ARN,
      scopes: ['read'],
      grantType: 'CLIENT_CREDENTIALS' as const,
      customParameters: { audience: 'orders' },
    },
  },
};
/** The settings above as the target's route answers them. */
const ROLE_DTO = {
  type: 'GATEWAY_IAM_ROLE',
  iamService: null,
  providerArn: null,
  scopes: [],
  grantType: null,
  location: null,
  parameterName: null,
  prefix: null,
};
const LAMBDA_DTO = {
  type: 'LAMBDA',
  lambdaArn: LAMBDA_ARN,
  toolSchema: TOOL_SCHEMA,
  openApiSchema: null,
  endpoint: null,
};
const OAUTH_DTO = {
  type: 'OAUTH',
  iamService: null,
  providerArn: PROVIDER_ARN,
  scopes: ['read'],
  grantType: 'CLIENT_CREDENTIALS',
  location: null,
  parameterName: null,
  prefix: null,
};

function storeTarget(overrides: Partial<GetGatewayTargetCommandOutput>): void {
  controlMock.on(GetGatewayTargetCommand).resolves({
    gatewayArn: `${ACCOUNT_ARN}:gateway/lc-gw`,
    targetId: 'tgt0000001',
    name: 'orders',
    description: 'Orders tools',
    status: 'READY',
    createdAt: OPENED_AT,
    updatedAt: OPENED_AT,
    targetConfiguration: LAMBDA_CONFIGURATION,
    credentialProviderConfigurations: [{ credentialProviderType: 'GATEWAY_IAM_ROLE' }],
    metadataConfiguration: { allowedRequestHeaders: ['x-tenant'] },
    ...overrides,
  });
}

function sentUpdate() {
  return controlMock.commandCalls(UpdateGatewayTargetCommand)[0]?.args[0].input;
}

beforeEach(() => {
  controlMock.reset();
  controlMock.on(UpdateGatewayTargetCommand).resolves({});
});

describe('update of a gateway target', () => {
  it('should change the name and keep every other setting', async () => {
    storeTarget({});
    const { status } = await callRoute(routes, TARGET_PATH, 'PATCH', { name: 'orders-2' });
    expect(status).toBe(200);
    expect(sentUpdate()).toEqual({
      gatewayIdentifier: 'lc-gw',
      targetId: 'tgt0000001',
      name: 'orders-2',
      description: 'Orders tools',
      targetConfiguration: LAMBDA_CONFIGURATION,
      credentialProviderConfigurations: [{ credentialProviderType: 'GATEWAY_IAM_ROLE' }],
      metadataConfiguration: { allowedRequestHeaders: ['x-tenant'] },
    });
  });

  it('should remove an emptied description', async () => {
    storeTarget({});
    await callRoute(routes, TARGET_PATH, 'PATCH', { description: '' });
    expect(sentUpdate()).toMatchObject({ name: 'orders', description: undefined });
  });

  it('should change the function and keep a tool schema that is in S3', async () => {
    const toolSchema = { s3: { uri: 's3://lc-schemas/tools.json' } };
    storeTarget({
      targetConfiguration: { mcp: { lambda: { lambdaArn: LAMBDA_ARN, toolSchema } } },
    });
    await callRoute(routes, TARGET_PATH, 'PATCH', {
      configuration: { type: 'LAMBDA', lambdaArn: NEW_LAMBDA_ARN },
    });
    expect(sentUpdate()?.targetConfiguration).toEqual({
      mcp: { lambda: { lambdaArn: NEW_LAMBDA_ARN, toolSchema } },
    });
  });

  it('should change the endpoint of an MCP server and keep how it lists its tools', async () => {
    const mcpServer = { endpoint: 'https://old.example.com/mcp', listingMode: 'DYNAMIC' as const };
    storeTarget({ targetConfiguration: { mcp: { mcpServer } } });
    await callRoute(routes, TARGET_PATH, 'PATCH', {
      configuration: { type: 'MCP_SERVER', endpoint: 'https://new.example.com/mcp' },
    });
    expect(sentUpdate()?.targetConfiguration).toEqual({
      mcp: { mcpServer: { endpoint: 'https://new.example.com/mcp', listingMode: 'DYNAMIC' } },
    });
  });

  it('should change the scopes and keep the custom parameters of the OAuth client', async () => {
    storeTarget({ credentialProviderConfigurations: [OAUTH] });
    const { status } = await callRoute(routes, TARGET_PATH, 'PATCH', {
      outboundAuth: { type: 'OAUTH', providerArn: PROVIDER_ARN, scopes: ['read', 'write'] },
      loaded: { configuration: LAMBDA_DTO, outboundAuth: [OAUTH_DTO] },
    });
    expect(status).toBe(200);
    expect(
      sentUpdate()?.credentialProviderConfigurations?.[0]?.credentialProvider
        ?.oauthCredentialProvider,
    ).toEqual({
      providerArn: PROVIDER_ARN,
      scopes: ['read', 'write'],
      grantType: 'CLIENT_CREDENTIALS',
      customParameters: { audience: 'orders' },
    });
  });

  describe('with the ARN of an API key as the OAuth client', () => {
    const providerArn = `${ACCOUNT_ARN}:token-vault/default/apikeycredentialprovider/lc`;
    const outboundAuth = { type: 'OAUTH', providerArn, scopes: ['read', 'write'] };

    it('should refuse it when another one is stored', async () => {
      storeTarget({ credentialProviderConfigurations: [OAUTH] });
      const { status } = await callRoute(routes, TARGET_PATH, 'PATCH', {
        outboundAuth,
        loaded: { configuration: LAMBDA_DTO, outboundAuth: [OAUTH_DTO] },
      });
      expect(status).toBe(400);
      expect(sentUpdate()).toBeUndefined();
    });

    it('should change the scopes when it is stored so', async () => {
      const oauthCredentialProvider = {
        ...OAUTH.credentialProvider.oauthCredentialProvider,
        providerArn,
      };
      storeTarget({
        credentialProviderConfigurations: [
          { ...OAUTH, credentialProvider: { oauthCredentialProvider } },
        ],
      });
      const { status } = await callRoute(routes, TARGET_PATH, 'PATCH', {
        outboundAuth,
        loaded: { configuration: LAMBDA_DTO, outboundAuth: [{ ...OAUTH_DTO, providerArn }] },
      });
      expect(status).toBe(200);
      expect(
        sentUpdate()?.credentialProviderConfigurations?.[0]?.credentialProvider
          ?.oauthCredentialProvider,
      ).toMatchObject({ providerArn, scopes: ['read', 'write'] });
    });
  });

  it('should name the gateway role for a target that gets no authorization', async () => {
    storeTarget({ credentialProviderConfigurations: [OAUTH] });
    await callRoute(routes, TARGET_PATH, 'PATCH', { outboundAuth: { type: 'NONE' } });
    expect(sentUpdate()?.credentialProviderConfigurations).toEqual([
      { credentialProviderType: 'GATEWAY_IAM_ROLE' },
    ]);
  });

  it.each([
    [
      'the outbound auth',
      { configuration: { type: 'LAMBDA', lambdaArn: NEW_LAMBDA_ARN } },
      { configuration: LAMBDA_DTO, outboundAuth: [OAUTH_DTO] },
    ],
    [
      'the tool schema',
      { outboundAuth: { type: 'GATEWAY_IAM_ROLE' } },
      {
        configuration: { ...LAMBDA_DTO, toolSchema: [{ ...TOOL_SCHEMA[0], name: 'older' }] },
        outboundAuth: [ROLE_DTO],
      },
    ],
    [
      'the target type',
      { configuration: { type: 'MCP_SERVER', endpoint: 'https://new.example.com/mcp' } },
      {
        configuration: {
          ...LAMBDA_DTO,
          type: 'MCP_SERVER',
          lambdaArn: null,
          toolSchema: null,
          endpoint: 'https://old.example.com/mcp',
        },
        outboundAuth: [ROLE_DTO],
      },
    ],
  ])(
    'should answer 409 when %s changed since the page was opened',
    async (_setting, changes, loaded) => {
      storeTarget({});
      const { status, body } = await callRoute(routes, TARGET_PATH, 'PATCH', {
        ...changes,
        loaded,
      });
      expect(status).toBe(409);
      expect(body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(sentUpdate()).toBeUndefined();
    },
  );

  it('should save a target of the opened type over one that was given another type elsewhere', async () => {
    storeTarget({
      targetConfiguration: { mcp: { mcpServer: { endpoint: 'https://new.example.com/mcp' } } },
      credentialProviderConfigurations: [],
    });
    const { status } = await callRoute(routes, TARGET_PATH, 'PATCH', {
      configuration: { type: 'LAMBDA', lambdaArn: LAMBDA_ARN, toolSchema: TOOL_SCHEMA },
      outboundAuth: { type: 'GATEWAY_IAM_ROLE' },
    });
    expect(status).toBe(200);
    expect(sentUpdate()?.targetConfiguration).toEqual(LAMBDA_CONFIGURATION);
  });
});
