import {
  BedrockAgentCoreControlClient,
  CreateBrowserCommand,
  CreateBrowserProfileCommand,
  CreateConfigurationBundleCommand,
  CreateGatewayCommand,
  CreateGatewayTargetCommand,
  DeleteBrowserCommand,
  DeleteGatewayCommand,
  GetBrowserCommand,
  GetBrowserProfileCommand,
  GetCodeInterpreterCommand,
  GetConfigurationBundleCommand,
  GetConfigurationBundleVersionCommand,
  GetGatewayCommand,
  GetGatewayTargetCommand,
  GetPolicyEngineCommand,
  ListBrowsersCommand,
  ListConfigurationBundlesCommand,
  ListConfigurationBundleVersionsCommand,
  ListGatewayTargetsCommand,
  ResourceNotFoundException,
  SynchronizeGatewayTargetsCommand,
  type ToolDefinition,
  UpdateConfigurationBundleCommand,
  UpdateGatewayCommand,
  ValidationException,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createToolsRoutes } from './routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const routes = withApiErrors(createToolsRoutes(createTestAgentCoreContext()));

const ACCOUNT_ARN = 'arn:aws:bedrock-agentcore:us-east-1:000000000000';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-agentcore-tools-role';
const LAMBDA_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-agentcore-tools-fn';
const PROVIDER_ARN = `${ACCOUNT_ARN}:token-vault/default/apikeycredentialprovider/lc`;
const OAUTH_PROVIDER_ARN = `${ACCOUNT_ARN}:token-vault/default/oauth2credentialprovider/lc`;
const BROWSER_ID = 'lc_agentcore_tools_browser-a1b2c3d4e5';
const GATEWAY_ID = 'lc-agentcore-tools-gw-a1b2c3d4e5';
const TARGET_ID = 'tgt0000001';
const BUNDLE_ID = 'lc_agentcore_tools_bundle-a1b2c3d4e5';
const VERSION_ID = '5b8e11bf-7fa3-4714-9ff2-da4724d77ae4';
const CREATED_AT = new Date('2026-11-20T20:53:10.902Z');
const DISCOVERY_URL = 'https://issuer.example.com/.well-known/openid-configuration';
const TOOL_SCHEMA: ToolDefinition[] = [
  {
    name: 'get_weather',
    description: 'Weather for a city',
    inputSchema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] },
  },
];

function notFound(message: string): ResourceNotFoundException {
  return new ResourceNotFoundException({ message, $metadata: { httpStatusCode: 404 } });
}

function gatewayResponse(overrides: Record<string, unknown> = {}) {
  return {
    gatewayId: GATEWAY_ID,
    gatewayArn: `${ACCOUNT_ARN}:gateway/${GATEWAY_ID}`,
    gatewayUrl: `https://127.0.0.1:9297/_aws/bedrock-agentcore-gateway/${GATEWAY_ID}/mcp`,
    name: 'lc-agentcore-tools-gw',
    status: 'READY' as const,
    roleArn: ROLE_ARN,
    protocolType: 'MCP' as const,
    authorizerType: 'AWS_IAM' as const,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}

beforeEach(() => {
  controlMock.reset();
});

describe('AgentCore tools routes', () => {
  describe('browsers', () => {
    it('should list every page of browsers and mark the built-in one', async () => {
      // Arrange
      controlMock
        .on(ListBrowsersCommand)
        .resolvesOnce({
          browserSummaries: [
            {
              browserId: 'aws.browser.v1',
              browserArn: `${ACCOUNT_ARN}:browser/aws.browser.v1`,
              name: 'aws_browser_v1',
              status: 'READY',
              createdAt: CREATED_AT,
            },
          ],
          nextToken: 'page-2',
        })
        .resolvesOnce({
          browserSummaries: [
            {
              browserId: BROWSER_ID,
              browserArn: `${ACCOUNT_ARN}:browser-custom/${BROWSER_ID}`,
              name: 'lc_agentcore_tools_browser',
              description: 'Research',
              status: 'READY',
              createdAt: CREATED_AT,
            },
          ],
        });

      // Act
      const response = await callRoute(routes, '/browsers');

      // Assert
      expect(response.status).toBe(200);
      const browsers = (response.body as { browsers: { id: string; builtIn: boolean }[] }).browsers;
      expect(browsers.map(({ id, builtIn }) => ({ id, builtIn }))).toEqual([
        { id: 'aws.browser.v1', builtIn: true },
        { id: BROWSER_ID, builtIn: false },
      ]);
      expect(controlMock.commandCalls(ListBrowsersCommand)[1]?.args[0].input).toEqual({
        nextToken: 'page-2',
      });
    });

    it('should create a public browser with a recording and answer 201 with its details', async () => {
      // Arrange
      controlMock.on(CreateBrowserCommand).resolves({ browserId: BROWSER_ID, status: 'READY' });
      controlMock.on(GetBrowserCommand).resolves({
        browserId: BROWSER_ID,
        browserArn: `${ACCOUNT_ARN}:browser-custom/${BROWSER_ID}`,
        name: 'lc_agentcore_tools_browser',
        status: 'READY',
        networkConfiguration: { networkMode: 'PUBLIC' },
        executionRoleArn: ROLE_ARN,
        recording: { enabled: true, s3Location: { bucket: 'lc-recordings', prefix: 'sessions/' } },
        createdAt: CREATED_AT,
        lastUpdatedAt: CREATED_AT,
      });

      // Act
      const response = await callRoute(routes, '/browsers', 'POST', {
        name: 'lc_agentcore_tools_browser',
        executionRoleArn: ROLE_ARN,
        recordingS3Uri: 's3://lc-recordings/sessions/',
        tags: { team: 'support' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(controlMock.commandCalls(CreateBrowserCommand)[0]?.args[0].input).toEqual({
        name: 'lc_agentcore_tools_browser',
        executionRoleArn: ROLE_ARN,
        networkConfiguration: { networkMode: 'PUBLIC' },
        recording: { enabled: true, s3Location: { bucket: 'lc-recordings', prefix: 'sessions/' } },
        tags: { team: 'support' },
      });
      expect(response.body).toMatchObject({
        browser: {
          id: BROWSER_ID,
          builtIn: false,
          networkMode: 'PUBLIC',
          recording: { enabled: true, bucket: 'lc-recordings', prefix: 'sessions/' },
        },
      });
    });

    it('should refuse a recording without an execution role or without a prefix', async () => {
      // Act
      const withoutRole = await callRoute(routes, '/browsers', 'POST', {
        name: 'lc_agentcore_tools_browser',
        recordingS3Uri: 's3://lc-recordings/sessions/',
      });
      const withoutPrefix = await callRoute(routes, '/browsers', 'POST', {
        name: 'lc_agentcore_tools_browser',
        executionRoleArn: ROLE_ARN,
        recordingS3Uri: 's3://lc-recordings/',
      });

      // Assert
      expect(withoutRole.status).toBe(400);
      expect(withoutPrefix.status).toBe(400);
      expect(controlMock.commandCalls(CreateBrowserCommand)).toHaveLength(0);
    });

    it('should refuse a browser name with hyphens', async () => {
      // Act
      const response = await callRoute(routes, '/browsers', 'POST', { name: 'lc-browser' });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    });

    it('should delete a browser and answer 404 for one that does not exist', async () => {
      // Arrange
      controlMock
        .on(DeleteBrowserCommand, { browserId: BROWSER_ID })
        .resolves({ browserId: BROWSER_ID, status: 'DELETED' })
        .on(DeleteBrowserCommand, { browserId: 'missing' })
        .rejects(notFound('Browser with ID missing does not exist'));

      // Act
      const deleted = await callRoute(routes, `/browsers/${BROWSER_ID}`, 'DELETE');
      const missing = await callRoute(routes, '/browsers/missing', 'DELETE');

      // Assert
      expect(deleted).toEqual({ status: 204, body: null });
      expect(missing.status).toBe(404);
    });
  });

  describe('browser profiles and the code interpreter', () => {
    it('should create a profile, answer 201 with it and read it again', async () => {
      // Arrange
      controlMock
        .on(CreateBrowserProfileCommand)
        .resolves({ profileId: 'lc_agentcore_tools_profile-a1b2c3d4e5', status: 'READY' });
      controlMock.on(GetBrowserProfileCommand).resolves({
        profileId: 'lc_agentcore_tools_profile-a1b2c3d4e5',
        profileArn: `${ACCOUNT_ARN}:browser-profile/lc_agentcore_tools_profile-a1b2c3d4e5`,
        name: 'lc_agentcore_tools_profile',
        description: 'Signed in',
        status: 'READY',
        createdAt: CREATED_AT,
        lastUpdatedAt: CREATED_AT,
      });

      // Act
      const response = await callRoute(routes, '/browser-profiles', 'POST', {
        name: 'lc_agentcore_tools_profile',
        description: 'Signed in',
        tags: {},
      });
      const read = await callRoute(
        routes,
        '/browser-profiles/lc_agentcore_tools_profile-a1b2c3d4e5',
      );

      // Assert
      expect(response.status).toBe(201);
      // The service refuses an empty map of tags
      expect(controlMock.commandCalls(CreateBrowserProfileCommand)[0]?.args[0].input).toEqual({
        name: 'lc_agentcore_tools_profile',
        description: 'Signed in',
      });
      expect(read.body).toEqual(response.body);
      expect(response.body).toEqual({
        browserProfile: {
          id: 'lc_agentcore_tools_profile-a1b2c3d4e5',
          arn: `${ACCOUNT_ARN}:browser-profile/lc_agentcore_tools_profile-a1b2c3d4e5`,
          name: 'lc_agentcore_tools_profile',
          description: 'Signed in',
          status: 'READY',
          createdAt: CREATED_AT.toISOString(),
          lastUpdatedAt: CREATED_AT.toISOString(),
        },
      });
    });

    it('should read the built-in code interpreter', async () => {
      // Arrange
      controlMock.on(GetCodeInterpreterCommand).resolves({
        codeInterpreterId: 'aws.codeinterpreter.v1',
        codeInterpreterArn: `${ACCOUNT_ARN}:code-interpreter/aws.codeinterpreter.v1`,
        name: 'aws_codeinterpreter_v1',
        status: 'READY',
        networkConfiguration: { networkMode: 'SANDBOX' },
        createdAt: CREATED_AT,
        lastUpdatedAt: CREATED_AT,
      });

      // Act
      const response = await callRoute(routes, '/code-interpreters/aws.codeinterpreter.v1');

      // Assert
      expect(response.body).toMatchObject({
        codeInterpreter: { id: 'aws.codeinterpreter.v1', builtIn: true, networkMode: 'SANDBOX' },
      });
    });
  });

  describe('gateways', () => {
    it('should create an IAM gateway with the MCP protocol and answer 201', async () => {
      // Arrange
      controlMock.on(CreateGatewayCommand).resolves({ gatewayId: GATEWAY_ID, status: 'CREATING' });
      controlMock.on(GetGatewayCommand).resolves(gatewayResponse({ status: 'CREATING' }));

      // Act
      const response = await callRoute(routes, '/gateways', 'POST', {
        name: 'lc-agentcore-tools-gw',
        description: 'Tools',
        roleArn: ROLE_ARN,
        authorizer: { type: 'AWS_IAM' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(controlMock.commandCalls(CreateGatewayCommand)[0]?.args[0].input).toEqual({
        name: 'lc-agentcore-tools-gw',
        description: 'Tools',
        roleArn: ROLE_ARN,
        protocolType: 'MCP',
        authorizerType: 'AWS_IAM',
        authorizerConfiguration: undefined,
      });
      expect(response.body).toMatchObject({ gateway: { id: GATEWAY_ID, status: 'CREATING' } });
    });

    it('should send the JWT authorizer and refuse one that limits nothing', async () => {
      // Arrange
      controlMock.on(CreateGatewayCommand).resolves({ gatewayId: GATEWAY_ID });
      controlMock.on(GetGatewayCommand).resolves(
        gatewayResponse({
          authorizerType: 'CUSTOM_JWT',
          authorizerConfiguration: {
            customJWTAuthorizer: { discoveryUrl: DISCOVERY_URL, allowedClients: ['client-1'] },
          },
        }),
      );
      const authorizer = { type: 'CUSTOM_JWT', discoveryUrl: DISCOVERY_URL };

      // Act
      const refused = await callRoute(routes, '/gateways', 'POST', {
        name: 'lc-agentcore-tools-gw',
        roleArn: ROLE_ARN,
        authorizer,
      });
      const created = await callRoute(routes, '/gateways', 'POST', {
        name: 'lc-agentcore-tools-gw',
        roleArn: ROLE_ARN,
        authorizer: { ...authorizer, allowedClients: ['client-1'] },
      });

      // Assert
      expect(refused.status).toBe(400);
      expect(created.status).toBe(201);
      expect(controlMock.commandCalls(CreateGatewayCommand)[0]?.args[0].input).toMatchObject({
        authorizerType: 'CUSTOM_JWT',
        authorizerConfiguration: {
          customJWTAuthorizer: {
            discoveryUrl: DISCOVERY_URL,
            allowedAudience: undefined,
            allowedClients: ['client-1'],
          },
        },
      });
      expect(created.body).toMatchObject({
        gateway: {
          jwt: {
            discoveryUrl: DISCOVERY_URL,
            allowedAudiences: [],
            allowedClients: ['client-1'],
            allowedScopes: [],
            customClaims: [],
            allowedGateways: [],
            advertisedScopeMapping: {},
          },
        },
      });
    });

    describe('when an edited gateway is saved', () => {
      const gatewayPath = `/gateways/${GATEWAY_ID}`;
      /** Settings that the edit form does not have. */
      const OTHER_SETTINGS = {
        protocolConfiguration: { mcp: { instructions: 'be kind', searchType: 'SEMANTIC' } },
        kmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000000',
        policyEngineConfiguration: { arn: `${ACCOUNT_ARN}:policy-engine/lc`, mode: 'ENFORCE' },
        exceptionLevel: 'DEBUG',
        interceptorConfigurations: [
          {
            interceptor: { lambda: { arn: LAMBDA_ARN } },
            interceptionPoints: ['REQUEST'],
          },
        ],
        wafConfiguration: { failureMode: 'FAIL_OPEN' },
      };
      const STORED_CLAIM = {
        inboundTokenClaimName: 'team',
        inboundTokenClaimValueType: 'STRING',
        authorizingClaimMatchValue: {
          claimMatchValue: { matchValueString: 'support' },
          claimMatchOperator: 'EQUALS',
        },
      };
      const STORED_AUTHORIZER = {
        customJWTAuthorizer: {
          discoveryUrl: DISCOVERY_URL,
          allowedClients: ['client-1'],
          customClaims: [STORED_CLAIM],
        },
      };
      const JWT_GATEWAY = gatewayResponse({
        ...OTHER_SETTINGS,
        description: 'Tools',
        authorizerType: 'CUSTOM_JWT',
        authorizerConfiguration: STORED_AUTHORIZER,
        webAclArn: 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/lc/1',
        workloadIdentityDetails: { workloadIdentityArn: `${ACCOUNT_ARN}:workload-identity/lc` },
      });
      const LOADED = {
        authorizerType: 'CUSTOM_JWT',
        jwt: {
          discoveryUrl: DISCOVERY_URL,
          allowedAudiences: [],
          allowedClients: ['client-1'],
          allowedScopes: [],
          customClaims: [
            { name: 'team', valueType: 'STRING', operator: 'EQUALS', values: ['support'] },
          ],
          allowedGateways: [],
          advertisedScopeMapping: {},
        },
      };
      const authorizer = {
        type: 'CUSTOM_JWT',
        discoveryUrl: DISCOVERY_URL,
        allowedClients: ['client-2'],
        allowedScopes: ['read'],
      };

      beforeEach(() => {
        controlMock.on(GetGatewayCommand).resolves(JWT_GATEWAY);
        controlMock.on(UpdateGatewayCommand).resolves({ gatewayId: GATEWAY_ID });
      });

      function sentUpdate() {
        return controlMock.commandCalls(UpdateGatewayCommand)[0]?.args[0].input;
      }

      it('should change the description and keep every other setting', async () => {
        // Act
        const response = await callRoute(routes, gatewayPath, 'PATCH', { description: 'Updated' });

        // Assert
        expect(response.status).toBe(200);
        expect(sentUpdate()).toEqual({
          ...OTHER_SETTINGS,
          gatewayIdentifier: GATEWAY_ID,
          name: 'lc-agentcore-tools-gw',
          description: 'Updated',
          roleArn: ROLE_ARN,
          protocolType: 'MCP',
          authorizerType: 'CUSTOM_JWT',
          authorizerConfiguration: STORED_AUTHORIZER,
        });
      });

      it('should remove an emptied description', async () => {
        // Act
        await callRoute(routes, gatewayPath, 'PATCH', { description: '' });

        // Assert
        expect(sentUpdate()).toMatchObject({ description: undefined, ...OTHER_SETTINGS });
      });

      it('should change the JWT fields and keep the claims that the form does not have', async () => {
        // Act
        const response = await callRoute(routes, gatewayPath, 'PATCH', {
          authorizer,
          loaded: LOADED,
        });

        // Assert
        expect(response.status).toBe(200);
        expect(sentUpdate()?.authorizerConfiguration).toEqual({
          customJWTAuthorizer: {
            discoveryUrl: DISCOVERY_URL,
            allowedAudience: undefined,
            allowedClients: ['client-2'],
            allowedScopes: ['read'],
            customClaims: [STORED_CLAIM],
          },
        });
      });

      it('should put back the claims of the form when JWT was switched off elsewhere', async () => {
        // Arrange
        controlMock.on(GetGatewayCommand).resolves(gatewayResponse({ authorizerType: 'AWS_IAM' }));
        const groups = {
          name: 'groups',
          valueType: 'STRING_ARRAY',
          operator: 'CONTAINS_ANY',
          values: ['admins', 'support'],
        };

        // Act
        const response = await callRoute(routes, gatewayPath, 'PATCH', {
          authorizer: {
            ...authorizer,
            customClaims: [...LOADED.jwt.customClaims, groups],
            advertisedScopeMapping: { read: 'orders/read' },
          },
          loaded: { authorizerType: 'AWS_IAM', jwt: null },
        });

        // Assert
        expect(response.status).toBe(200);
        expect(sentUpdate()?.authorizerConfiguration).toEqual({
          customJWTAuthorizer: {
            discoveryUrl: DISCOVERY_URL,
            allowedAudience: undefined,
            allowedClients: ['client-2'],
            allowedScopes: ['read'],
            customClaims: [
              STORED_CLAIM,
              {
                inboundTokenClaimName: 'groups',
                inboundTokenClaimValueType: 'STRING_ARRAY',
                authorizingClaimMatchValue: {
                  claimMatchValue: { matchValueStringList: ['admins', 'support'] },
                  claimMatchOperator: 'CONTAINS_ANY',
                },
              },
            ],
            advertisedScopeMapping: { read: 'orders/read' },
          },
        });
      });

      it('should keep every other setting when the policy engine is changed or taken away', async () => {
        // Arrange
        controlMock.on(GetPolicyEngineCommand).resolves({});
        const { policyEngineConfiguration: stored, ...others } = OTHER_SETTINGS;
        const policyEngine = { arn: `${ACCOUNT_ARN}:policy-engine/lc-new`, mode: 'LOG_ONLY' };
        const loaded = { policyEngine: stored };

        // Act
        const changed = await callRoute(routes, gatewayPath, 'PATCH', { policyEngine, loaded });
        const removed = await callRoute(routes, gatewayPath, 'PATCH', {
          policyEngine: null,
          loaded,
        });

        // Assert
        expect([changed.status, removed.status]).toEqual([200, 200]);
        const kept = {
          ...others,
          description: 'Tools',
          roleArn: ROLE_ARN,
          authorizerConfiguration: STORED_AUTHORIZER,
        };
        const updates = controlMock.commandCalls(UpdateGatewayCommand);
        expect(updates.map(({ args }) => args[0].input)).toMatchObject([
          { ...kept, policyEngineConfiguration: policyEngine },
          { ...kept, policyEngineConfiguration: undefined },
        ]);
      });

      it('should refuse a policy engine that is gone, but not a change next to a stored one', async () => {
        // Arrange
        controlMock.on(GetPolicyEngineCommand).rejects(notFound('Policy engine not found'));
        const { arn, mode } = OTHER_SETTINGS.policyEngineConfiguration;
        const loaded = { policyEngine: { arn, mode } };

        // Act
        const refused = await callRoute(routes, gatewayPath, 'PATCH', {
          policyEngine: { arn: `${arn}_gone-abcdefghij`, mode },
          loaded,
        });
        const updatesAfterRefusal = controlMock.commandCalls(UpdateGatewayCommand).length;
        const renamed = await callRoute(routes, gatewayPath, 'PATCH', { description: 'Updated' });
        const removed = await callRoute(routes, gatewayPath, 'PATCH', {
          policyEngine: null,
          loaded,
        });

        // Assert
        const message =
          'Policy engine lc_gone-abcdefghij does not exist any more. Nothing was saved.';
        expect(refused).toMatchObject({ status: 400, body: { error: { message } } });
        expect(updatesAfterRefusal).toBe(0);
        expect([renamed.status, removed.status]).toEqual([200, 200]);
      });

      it('should drop the JWT configuration when the gateway goes back to IAM', async () => {
        // Act
        await callRoute(routes, gatewayPath, 'PATCH', {
          authorizer: { type: 'AWS_IAM' },
          loaded: LOADED,
        });

        // Assert
        expect(sentUpdate()).toMatchObject({
          authorizerType: 'AWS_IAM',
          authorizerConfiguration: undefined,
        });
      });

      it('should answer 409 when the authorization was changed since the page opened', async () => {
        // Act
        const response = await callRoute(routes, gatewayPath, 'PATCH', {
          authorizer,
          loaded: { ...LOADED, jwt: { ...LOADED.jwt, allowedClients: ['client-0'] } },
        });

        // Assert
        expect(response.status).toBe(409);
        expect(response.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
        expect(controlMock.commandCalls(UpdateGatewayCommand)).toHaveLength(0);
      });
    });

    it('should pass on the 400 for a gateway that still has targets', async () => {
      // Arrange
      controlMock.on(DeleteGatewayCommand).rejects(
        new ValidationException({
          message: 'Gateway with ID: gw has targets associated with it.',
          reason: 'CannotParse',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoute(routes, `/gateways/${GATEWAY_ID}`, 'DELETE');

      // Assert
      expect(response).toEqual({
        status: 400,
        body: {
          error: {
            code: 'ValidationException',
            message: 'Gateway with ID: gw has targets associated with it.',
          },
        },
      });
    });
  });

  describe('gateway targets', () => {
    function mockCreatedTarget() {
      controlMock.on(CreateGatewayTargetCommand).resolves({ targetId: TARGET_ID });
      controlMock.on(GetGatewayTargetCommand).resolves({
        gatewayArn: `${ACCOUNT_ARN}:gateway/${GATEWAY_ID}`,
        targetId: TARGET_ID,
        name: 'lc-agentcore-tools-target',
        status: 'READY',
        targetConfiguration: {
          mcp: { lambda: { lambdaArn: LAMBDA_ARN, toolSchema: { inlinePayload: TOOL_SCHEMA } } },
        },
        credentialProviderConfigurations: [{ credentialProviderType: 'GATEWAY_IAM_ROLE' }],
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      });
    }

    it('should add a Lambda target with the inline tool schema and the gateway role', async () => {
      // Arrange
      mockCreatedTarget();

      // Act
      const response = await callRoute(routes, `/gateways/${GATEWAY_ID}/targets`, 'POST', {
        name: 'lc-agentcore-tools-target',
        configuration: { type: 'LAMBDA', lambdaArn: LAMBDA_ARN, toolSchema: TOOL_SCHEMA },
        outboundAuth: { type: 'GATEWAY_IAM_ROLE' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(controlMock.commandCalls(CreateGatewayTargetCommand)[0]?.args[0].input).toEqual({
        gatewayIdentifier: GATEWAY_ID,
        name: 'lc-agentcore-tools-target',
        targetConfiguration: {
          mcp: { lambda: { lambdaArn: LAMBDA_ARN, toolSchema: { inlinePayload: TOOL_SCHEMA } } },
        },
        credentialProviderConfigurations: [{ credentialProviderType: 'GATEWAY_IAM_ROLE' }],
      });
      expect(response.body).toMatchObject({
        target: {
          id: TARGET_ID,
          targetType: 'LAMBDA',
          configuration: { type: 'LAMBDA', lambdaArn: LAMBDA_ARN, toolSchema: TOOL_SCHEMA },
          outboundAuth: [{ type: 'GATEWAY_IAM_ROLE', providerArn: null }],
        },
      });
    });

    it('should send an API key provider for an OpenAPI target', async () => {
      // Arrange
      mockCreatedTarget();

      // Act
      await callRoute(routes, `/gateways/${GATEWAY_ID}/targets`, 'POST', {
        name: 'lc-agentcore-tools-openapi',
        configuration: { type: 'OPEN_API_SCHEMA', schema: '{"openapi":"3.0.0"}' },
        outboundAuth: { type: 'API_KEY', providerArn: PROVIDER_ARN, parameterName: 'x-api-key' },
      });

      // Assert
      expect(controlMock.commandCalls(CreateGatewayTargetCommand)[0]?.args[0].input).toMatchObject({
        targetConfiguration: { mcp: { openApiSchema: { inlinePayload: '{"openapi":"3.0.0"}' } } },
        credentialProviderConfigurations: [
          {
            credentialProviderType: 'API_KEY',
            credentialProvider: {
              apiKeyCredentialProvider: {
                providerArn: PROVIDER_ARN,
                credentialLocation: 'HEADER',
                credentialParameterName: 'x-api-key',
              },
            },
          },
        ],
      });
    });

    it('should send no credentials for an MCP server without authorization', async () => {
      // Arrange
      mockCreatedTarget();

      // Act
      await callRoute(routes, `/gateways/${GATEWAY_ID}/targets`, 'POST', {
        name: 'lc-agentcore-tools-mcp',
        configuration: { type: 'MCP_SERVER', endpoint: 'https://tools.example.com/mcp' },
        outboundAuth: { type: 'NONE' },
      });

      // Assert
      const input = controlMock.commandCalls(CreateGatewayTargetCommand)[0]?.args[0].input;
      expect(input?.targetConfiguration).toEqual({
        mcp: { mcpServer: { endpoint: 'https://tools.example.com/mcp' } },
      });
      expect(input?.credentialProviderConfigurations).toBeUndefined();
    });

    it('should refuse outbound auth that does not fit the target type', async () => {
      // Act
      const response = await callRoute(routes, `/gateways/${GATEWAY_ID}/targets`, 'POST', {
        name: 'lc-agentcore-tools-target',
        configuration: { type: 'LAMBDA', lambdaArn: LAMBDA_ARN, toolSchema: TOOL_SCHEMA },
        outboundAuth: { type: 'OAUTH', providerArn: OAUTH_PROVIDER_ARN, scopes: ['read'] },
      });

      // Assert
      expect(response.status).toBe(400);
      expect(controlMock.commandCalls(CreateGatewayTargetCommand)).toHaveLength(0);
    });

    it.each([
      ['OAUTH', PROVIDER_ARN],
      ['API_KEY', OAUTH_PROVIDER_ARN],
    ])('should refuse %s with the credential provider %s', async (type, providerArn) => {
      const response = await callRoute(routes, `/gateways/${GATEWAY_ID}/targets`, 'POST', {
        name: 'lc-agentcore-tools-target',
        configuration: { type: 'OPEN_API_SCHEMA', schema: '{"openapi":"3.0.0"}' },
        outboundAuth: { type, providerArn },
      });
      expect(response.status).toBe(400);
      expect(controlMock.commandCalls(CreateGatewayTargetCommand)).toHaveLength(0);
    });

    it('should list the targets with their type and synchronize one', async () => {
      // Arrange
      controlMock.on(ListGatewayTargetsCommand).resolves({
        items: [
          {
            targetId: TARGET_ID,
            name: 'lc-agentcore-tools-mcp',
            status: 'FAILED',
            targetType: 'MCP_SERVER',
            createdAt: CREATED_AT,
            updatedAt: CREATED_AT,
          },
        ],
      });
      controlMock.on(SynchronizeGatewayTargetsCommand).resolves({});
      controlMock.on(GetGatewayTargetCommand).resolves({
        targetId: TARGET_ID,
        name: 'lc-agentcore-tools-mcp',
        status: 'SYNCHRONIZING',
        targetConfiguration: { mcp: { mcpServer: { endpoint: 'https://tools.example.com/mcp' } } },
      });

      // Act
      const list = await callRoute(routes, `/gateways/${GATEWAY_ID}/targets`);
      const synchronized = await callRoute(routes, `/gateways/${GATEWAY_ID}/synchronize`, 'POST', {
        targetId: TARGET_ID,
      });

      // Assert
      expect(list.body).toMatchObject({
        targets: [{ id: TARGET_ID, status: 'FAILED', targetType: 'MCP_SERVER' }],
      });
      expect(controlMock.commandCalls(SynchronizeGatewayTargetsCommand)[0]?.args[0].input).toEqual({
        gatewayIdentifier: GATEWAY_ID,
        targetIdList: [TARGET_ID],
      });
      expect(synchronized.body).toMatchObject({
        target: {
          status: 'SYNCHRONIZING',
          configuration: { type: 'MCP_SERVER', endpoint: 'https://tools.example.com/mcp' },
        },
      });
    });
  });

  describe('configuration bundles', () => {
    const COMPONENT_ID = `${ACCOUNT_ARN}:gateway/${GATEWAY_ID}`;

    function mockBundle() {
      controlMock.on(GetConfigurationBundleCommand).resolves({
        bundleId: BUNDLE_ID,
        bundleArn: `${ACCOUNT_ARN}:configuration-bundle/${BUNDLE_ID}`,
        bundleName: 'lc_agentcore_tools_bundle',
        versionId: VERSION_ID,
        components: { [COMPONENT_ID]: { configuration: { model: 'fast' } } },
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
        lineageMetadata: { parentVersionIds: [], branchName: 'mainline', commitMessage: 'First' },
      });
    }

    it('should create a bundle from the component list and answer 201 with its details', async () => {
      // Arrange
      controlMock
        .on(CreateConfigurationBundleCommand)
        .resolves({ bundleId: BUNDLE_ID, versionId: VERSION_ID });
      mockBundle();

      // Act
      const response = await callRoute(routes, '/configuration-bundles', 'POST', {
        name: 'lc_agentcore_tools_bundle',
        commitMessage: 'First',
        components: [{ id: COMPONENT_ID, configuration: '{"model":"fast"}' }],
        tags: { team: 'support' },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(controlMock.commandCalls(CreateConfigurationBundleCommand)[0]?.args[0].input).toEqual({
        bundleName: 'lc_agentcore_tools_bundle',
        commitMessage: 'First',
        components: { [COMPONENT_ID]: { configuration: { model: 'fast' } } },
        tags: { team: 'support' },
      });
      expect(response.body).toEqual({
        configurationBundle: {
          id: BUNDLE_ID,
          arn: `${ACCOUNT_ARN}:configuration-bundle/${BUNDLE_ID}`,
          name: 'lc_agentcore_tools_bundle',
          description: null,
          createdAt: CREATED_AT.toISOString(),
          versionId: VERSION_ID,
          components: [{ id: COMPONENT_ID, configuration: '{"model":"fast"}' }],
          updatedAt: CREATED_AT.toISOString(),
          lineage: {
            branchName: 'mainline',
            commitMessage: 'First',
            parentVersionIds: [],
            createdByName: null,
            createdByArn: null,
          },
        },
      });
    });

    it('should refuse a bundle without components, with one twice or without an object', async () => {
      // Act
      const empty = await callRoute(routes, '/configuration-bundles', 'POST', {
        name: 'lc_agentcore_tools_bundle',
        components: [],
      });
      const twice = await callRoute(routes, '/configuration-bundles', 'POST', {
        name: 'lc_agentcore_tools_bundle',
        components: [
          { id: COMPONENT_ID, configuration: '{}' },
          { id: COMPONENT_ID, configuration: '{}' },
        ],
      });
      const list = await callRoute(routes, '/configuration-bundles', 'POST', {
        name: 'lc_agentcore_tools_bundle',
        components: [{ id: COMPONENT_ID, configuration: '[1]' }],
      });

      // Assert
      expect(empty.status).toBe(400);
      expect(twice.status).toBe(400);
      expect(list.status).toBe(400);
    });

    describe('when an edited bundle is saved', () => {
      const OTHER_ID = `${ACCOUNT_ARN}:gateway/lc-other`;
      const BIG_NUMBER = 12345678901234567890n;
      const path = `/configuration-bundles/${BUNDLE_ID}`;

      beforeEach(() => {
        controlMock.on(GetConfigurationBundleCommand).resolves({
          bundleId: BUNDLE_ID,
          bundleArn: `${ACCOUNT_ARN}:configuration-bundle/${BUNDLE_ID}`,
          bundleName: 'lc_agentcore_tools_bundle',
          versionId: VERSION_ID,
          components: {
            [COMPONENT_ID]: { configuration: { model: 'fast' } },
            // The type of a document has no BigInt, but this is how the SDK reads such a number
            [OTHER_ID]: { configuration: { id: BIG_NUMBER as unknown as number } },
          },
          createdAt: CREATED_AT,
          updatedAt: CREATED_AT,
          lineageMetadata: { branchName: 'mainline' },
        });
        controlMock.on(UpdateConfigurationBundleCommand).resolves({});
      });

      function sentUpdate() {
        return controlMock.commandCalls(UpdateConfigurationBundleCommand)[0]?.args[0].input;
      }

      it('should change one component and send the others as they were read', async () => {
        const { status, body } = await callRoute(routes, path, 'PATCH', {
          commitMessage: 'Slower',
          components: {
            set: [{ id: COMPONENT_ID, configuration: `{"model":"slow","id":${BIG_NUMBER}}` }],
            remove: [],
          },
          loaded: { versionId: VERSION_ID },
        });
        expect(status).toBe(200);
        expect(sentUpdate()).toEqual({
          bundleId: BUNDLE_ID,
          commitMessage: 'Slower',
          components: {
            [COMPONENT_ID]: { configuration: { model: 'slow', id: BIG_NUMBER } },
            [OTHER_ID]: { configuration: { id: BIG_NUMBER } },
          },
          parentVersionIds: [VERSION_ID],
          branchName: 'mainline',
        });
        expect(body).toMatchObject({
          configurationBundle: {
            components: [
              { id: COMPONENT_ID },
              { id: OTHER_ID, configuration: '{"id":12345678901234567890}' },
            ],
          },
        });
      });

      it('should remove a component and keep the rest', async () => {
        await callRoute(routes, path, 'PATCH', {
          commitMessage: 'Remove',
          components: { set: [], remove: [OTHER_ID] },
        });
        expect(sentUpdate()?.components).toEqual({
          [COMPONENT_ID]: { configuration: { model: 'fast' } },
        });
      });

      it('should answer 409 when there is a newer version than the opened one', async () => {
        const { status, body } = await callRoute(routes, path, 'PATCH', {
          commitMessage: 'Rename',
          name: 'lc_other_name',
          loaded: { versionId: '066e75c3-6e1e-494a-afc0-e4529baeecc2' },
        });
        expect(status).toBe(409);
        expect(body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
        expect(sentUpdate()).toBeUndefined();
      });

      it('should list the versions with their commit messages', async () => {
        controlMock.on(ListConfigurationBundleVersionsCommand).resolves({
          versions: [
            {
              bundleArn: `${ACCOUNT_ARN}:configuration-bundle/${BUNDLE_ID}`,
              bundleId: BUNDLE_ID,
              versionId: VERSION_ID,
              versionCreatedAt: CREATED_AT,
              lineageMetadata: { branchName: 'mainline', commitMessage: 'First' },
            },
          ],
        });
        expect((await callRoute(routes, `${path}/versions`)).body).toEqual({
          versions: [
            {
              versionId: VERSION_ID,
              versionCreatedAt: CREATED_AT.toISOString(),
              lineage: {
                branchName: 'mainline',
                commitMessage: 'First',
                parentVersionIds: [],
                createdByName: null,
                createdByArn: null,
              },
            },
          ],
        });
      });
    });

    it('should list bundles and read a version', async () => {
      // Arrange
      controlMock.on(ListConfigurationBundlesCommand).resolves({
        bundles: [
          {
            bundleId: BUNDLE_ID,
            bundleArn: `${ACCOUNT_ARN}:configuration-bundle/${BUNDLE_ID}`,
            bundleName: 'lc_agentcore_tools_bundle',
            createdAt: CREATED_AT,
          },
        ],
      });
      controlMock.on(GetConfigurationBundleVersionCommand).resolves({
        bundleId: BUNDLE_ID,
        versionId: VERSION_ID,
        components: {},
        versionCreatedAt: CREATED_AT,
        lineageMetadata: { branchName: 'mainline', createdBy: { name: 'user' } },
      });

      // Act
      const list = await callRoute(routes, '/configuration-bundles');
      const version = await callRoute(
        routes,
        `/configuration-bundles/${BUNDLE_ID}/versions/${VERSION_ID}`,
      );

      // Assert
      expect(list.body).toMatchObject({
        configurationBundles: [{ id: BUNDLE_ID, name: 'lc_agentcore_tools_bundle' }],
      });
      expect(version.body).toMatchObject({
        version: {
          versionId: VERSION_ID,
          versionCreatedAt: CREATED_AT.toISOString(),
          lineage: { branchName: 'mainline', createdByName: 'user' },
        },
      });
    });
  });
});
