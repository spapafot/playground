import {
  CreateAgentRuntimeCommand,
  CreateAgentRuntimeEndpointCommand,
  type CreateAgentRuntimeRequest,
  CreateGatewayCommand,
  type CreateGatewayRequest,
  CreateMemoryCommand,
  CreateOauth2CredentialProviderCommand,
  type CustomClaimValidationType,
  type CustomOauth2ProviderConfigInput,
  DeleteAgentRuntimeCommand,
  DeleteAgentRuntimeEndpointCommand,
  DeleteGatewayCommand,
  DeleteOauth2CredentialProviderCommand,
  GetAgentRuntimeCommand,
  GetAgentRuntimeEndpointCommand,
  GetGatewayCommand,
  GetOauth2CredentialProviderCommand,
  UpdateGatewayCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { CreateRoleCommand } from '@aws-sdk/client-iam';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import { createLiveKmsKey, deleteLiveKmsKey } from '../bedrock/bedrock-live-context.js';
import {
  deleteLiveRole,
  liveControlClient,
  liveIamClient,
  sendLive,
  underscoreName,
  waitFor,
} from './agentcore-live-helpers.js';
import type { MemoryDto } from './identity-memory/memories-service.js';
import type { OAuthClientDto } from './identity-memory/outbound-auth-service.js';
import type { GatewayDto } from './tools/gateways-service.js';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;
const TEST_TIMEOUT_MS = 60_000;
const IMAGE_V1 = '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-ac-saves:v1';
const IMAGE_V2 = '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-ac-saves:v2';
const DISCOVERY_URL = 'https://idp.example.com/.well-known/openid-configuration';
const TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Principal: { Service: 'bedrock-agentcore.amazonaws.com' },
      Action: 'sts:AssumeRole',
    },
  ],
});
/** A claim that no form has. */
const TEAM_CLAIM: CustomClaimValidationType = {
  inboundTokenClaimName: 'team',
  inboundTokenClaimValueType: 'STRING',
  authorizingClaimMatchValue: {
    claimMatchValue: { matchValueString: 'support' },
    claimMatchOperator: 'EQUALS',
  },
};

/** Resources with settings that no form has: a save must change only what the user changed. */
describeLive('AgentCore saves keep what they do not show (live)', () => {
  const roleName = uniqueName('lc-ac-saves-role');
  let roleArn = '';

  beforeAll(async () => {
    const role = await sendLive('/service-roles', 'POST', { roleName });
    expect(role.status, JSON.stringify(role.body)).toBe(HTTP_CREATED);
    roleArn = (role.body?.role as { arn: string }).arn;
  });

  afterAll(() => deleteLiveRole(roleName));

  it('should delete only a service role that Playground made', async () => {
    // Arrange
    const newRole = uniqueName('lc-ac-refused-role');
    const otherRole = uniqueName('lc-ac-other-role');
    await liveIamClient().send(
      new CreateRoleCommand({ RoleName: otherRole, AssumeRolePolicyDocument: TRUST_POLICY }),
    );
    try {
      const created = await sendLive('/service-roles', 'POST', { roleName: newRole });

      // Act
      const deleted = await sendLive(`/service-roles/${newRole}`, 'DELETE');
      const kept = await sendLive(`/service-roles/${otherRole}`, 'DELETE');

      // Assert
      expect(created.body).toMatchObject({ created: true });
      expect(deleted.status).toBe(HTTP_NO_CONTENT);
      expect(kept.status).toBe(HTTP_BAD_REQUEST);
      const names = ((await sendLive('/service-roles')).body?.roles as { name: string }[]).map(
        ({ name }) => name,
      );
      expect(names).not.toContain(newRole);
      expect(names).toContain(otherRole);
    } finally {
      await deleteLiveRole(otherRole);
    }
  });

  it(
    'should keep the whole version of an agent and the version of its endpoint',
    async () => {
      // Arrange
      const control = liveControlClient();
      const settings: Partial<CreateAgentRuntimeRequest> = {
        description: 'Made with the SDK',
        networkConfiguration: { networkMode: 'PUBLIC' },
        protocolConfiguration: { serverProtocol: 'MCP' },
        authorizerConfiguration: {
          customJWTAuthorizer: {
            discoveryUrl: DISCOVERY_URL,
            allowedScopes: ['read'],
            customClaims: [TEAM_CLAIM],
          },
        },
        requestHeaderConfiguration: {
          requestHeaderAllowlist: ['X-Amzn-Bedrock-AgentCore-Runtime-Custom-Team'],
        },
        lifecycleConfiguration: { idleRuntimeSessionTimeout: 300, maxLifetime: 3600 },
        filesystemConfigurations: [{ sessionStorage: { mountPath: '/mnt/data' } }],
      };
      const { agentRuntimeId = '' } = await control.send(
        new CreateAgentRuntimeCommand({
          agentRuntimeName: underscoreName('lc_ac_saves'),
          agentRuntimeArtifact: { containerConfiguration: { containerUri: IMAGE_V1 } },
          roleArn,
          environmentVariables: { MODEL: 'haiku', STAGE: 'dev' },
          ...settings,
        }),
      );
      const readReady = () =>
        waitFor(
          () => control.send(new GetAgentRuntimeCommand({ agentRuntimeId })),
          (runtime) => runtime.status === 'READY',
        );
      const readEndpoint = () =>
        waitFor(
          () =>
            control.send(
              new GetAgentRuntimeEndpointCommand({ agentRuntimeId, endpointName: 'live' }),
            ),
          (endpoint) => endpoint.status === 'READY',
        );
      try {
        await readReady();
        await control.send(
          new CreateAgentRuntimeEndpointCommand({
            agentRuntimeId,
            name: 'live',
            agentRuntimeVersion: '1',
            description: 'Pinned',
          }),
        );
        await readEndpoint();

        // Act
        const saved = await sendLive(`/agent-runtimes/${agentRuntimeId}`, 'PATCH', {
          source: { type: 'CONTAINER', containerUri: IMAGE_V2 },
          environmentVariables: { set: { MODEL: 'sonnet' } },
        });
        const updated = await readReady();
        const moved = await sendLive(`/agent-runtimes/${agentRuntimeId}/endpoints/live`, 'PATCH', {
          version: '2',
        });
        await readEndpoint();
        const described = await sendLive(
          `/agent-runtimes/${agentRuntimeId}/endpoints/live`,
          'PATCH',
          { description: 'Production' },
        );
        const endpoint = await readEndpoint();

        // Assert
        expect(saved.status, JSON.stringify(saved.body)).toBe(HTTP_OK);
        expect(updated).toMatchObject({
          ...settings,
          agentRuntimeVersion: '2',
          roleArn,
          agentRuntimeArtifact: { containerConfiguration: { containerUri: IMAGE_V2 } },
          environmentVariables: { MODEL: 'sonnet', STAGE: 'dev' },
        });
        expect(moved.status, JSON.stringify(moved.body)).toBe(HTTP_OK);
        expect(described.status, JSON.stringify(described.body)).toBe(HTTP_OK);
        expect(endpoint).toMatchObject({
          liveVersion: '2',
          targetVersion: '2',
          description: 'Production',
        });
      } finally {
        await control
          .send(new DeleteAgentRuntimeEndpointCommand({ agentRuntimeId, endpointName: 'live' }))
          .catch(() => undefined);
        await control.send(new DeleteAgentRuntimeCommand({ agentRuntimeId }));
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should keep the settings of a gateway and refuse an outdated authorization',
    async () => {
      // Arrange
      const control = liveControlClient();
      const keyId = await createLiveKmsKey(liveApp(), uniqueName('lc-ac-saves'));
      const settings: Partial<CreateGatewayRequest> = {
        protocolType: 'MCP',
        protocolConfiguration: {
          mcp: {
            instructions: 'be kind',
            searchType: 'SEMANTIC',
            supportedVersions: ['2025-06-18'],
          },
        },
        kmsKeyArn: `arn:aws:kms:us-east-1:000000000000:key/${keyId}`,
        exceptionLevel: 'DEBUG',
      };
      const { gatewayId = '' } = await control.send(
        new CreateGatewayCommand({
          name: uniqueName('lc-ac-saves'),
          roleArn,
          description: 'Made with the SDK',
          authorizerType: 'CUSTOM_JWT',
          authorizerConfiguration: {
            customJWTAuthorizer: {
              discoveryUrl: DISCOVERY_URL,
              allowedScopes: ['read'],
              customClaims: [TEAM_CLAIM],
            },
          },
          ...settings,
        }),
      );
      const path = `/gateways/${gatewayId}`;
      const readReady = () =>
        waitFor(
          () => control.send(new GetGatewayCommand({ gatewayIdentifier: gatewayId })),
          (gateway) => gateway.status === 'READY',
        );
      const readLoaded = async () => {
        await readReady();
        const { authorizerType, jwt } = (await sendLive(path)).body?.gateway as GatewayDto;
        return { authorizerType, jwt };
      };
      const authorizer = {
        type: 'CUSTOM_JWT',
        discoveryUrl: DISCOVERY_URL,
        allowedScopes: ['read', 'write'],
      };
      try {
        const opened = await readLoaded();

        // Act
        const described = await sendLive(path, 'PATCH', { description: 'Saved in Playground' });
        const afterDescription = await readReady();
        const saved = await sendLive(path, 'PATCH', { authorizer, loaded: opened });
        const afterAuthorizer = await readReady();
        const refused = await sendLive(path, 'PATCH', { authorizer, loaded: opened });
        // JWT is switched off elsewhere, and the form saves its own authorization over that
        await control.send(
          new UpdateGatewayCommand({
            gatewayIdentifier: gatewayId,
            name: afterAuthorizer.name,
            roleArn,
            protocolType: 'MCP',
            authorizerType: 'AWS_IAM',
          }),
        );
        const switchedOff = await readLoaded();
        const switchedOn = await sendLive(path, 'PATCH', {
          authorizer: { ...authorizer, customClaims: opened.jwt?.customClaims },
          loaded: switchedOff,
        });
        const afterSwitch = await readReady();

        // Assert
        expect(described.status, JSON.stringify(described.body)).toBe(HTTP_OK);
        expect(afterDescription).toMatchObject({
          ...settings,
          roleArn,
          description: 'Saved in Playground',
          authorizerConfiguration: {
            customJWTAuthorizer: { allowedScopes: ['read'], customClaims: [TEAM_CLAIM] },
          },
        });
        expect(saved.status, JSON.stringify(saved.body)).toBe(HTTP_OK);
        expect(afterAuthorizer).toMatchObject({
          ...settings,
          description: 'Saved in Playground',
          authorizerConfiguration: {
            customJWTAuthorizer: { allowedScopes: ['read', 'write'], customClaims: [TEAM_CLAIM] },
          },
        });
        expect(refused.status).toBe(HTTP_CONFLICT);
        expect(refused.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
        expect(switchedOff).toEqual({ authorizerType: 'AWS_IAM', jwt: null });
        expect(switchedOn.status, JSON.stringify(switchedOn.body)).toBe(HTTP_OK);
        expect(afterSwitch.authorizerConfiguration).toMatchObject({
          customJWTAuthorizer: { customClaims: [TEAM_CLAIM] },
        });
      } finally {
        await control.send(new DeleteGatewayCommand({ gatewayIdentifier: gatewayId }));
        await deleteLiveKmsKey(liveApp(), keyId);
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should keep the settings of a custom OAuth client and refuse an outdated save',
    async () => {
      // Arrange
      const control = liveControlClient();
      const name = uniqueName('lc-ac-saves');
      const metadata = {
        issuer: 'https://idp.example.com',
        authorizationEndpoint: 'https://idp.example.com/authorize',
        tokenEndpoint: 'https://idp.example.com/token',
      };
      const hiddenMetadata = {
        responseTypes: ['code'],
        tokenEndpointAuthMethods: ['client_secret_post'],
      };
      const settings: Partial<CustomOauth2ProviderConfigInput> = {
        clientAuthenticationMethod: 'CLIENT_SECRET_POST',
        onBehalfOfTokenExchangeConfig: { grantType: 'TOKEN_EXCHANGE' },
        tokenRefreshConfig: { refreshBeforeExpirySeconds: 120 },
      };
      await control.send(
        new CreateOauth2CredentialProviderCommand({
          name,
          credentialProviderVendor: 'CustomOauth2',
          oauth2ProviderConfigInput: {
            customOauth2ProviderConfig: {
              clientId: 'client-1',
              clientSecret: 'first-secret',
              oauthDiscovery: { authorizationServerMetadata: { ...metadata, ...hiddenMetadata } },
              ...settings,
            },
          },
        }),
      );
      const path = `/oauth2-credential-providers/${name}`;
      const edited = {
        vendor: 'CustomOauth2',
        clientId: 'client-2',
        clientSecret: 'second-secret',
        authorizationServerMetadata: metadata,
      };
      try {
        const { updatedAt } = (await sendLive(path)).body?.credentialProvider as OAuthClientDto;

        // Act
        const saved = await sendLive(path, 'PUT', { ...edited, loaded: { updatedAt } });
        const after = await control.send(new GetOauth2CredentialProviderCommand({ name }));
        const refused = await sendLive(path, 'PUT', { ...edited, loaded: { updatedAt } });

        // Assert
        expect(saved.status, JSON.stringify(saved.body)).toBe(HTTP_OK);
        expect(after.oauth2ProviderConfigOutput?.customOauth2ProviderConfig).toMatchObject({
          clientId: 'client-2',
          oauthDiscovery: { authorizationServerMetadata: { ...metadata, ...hiddenMetadata } },
          ...settings,
        });
        expect(refused.status).toBe(HTTP_CONFLICT);
        expect(refused.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      } finally {
        await control.send(new DeleteOauth2CredentialProviderCommand({ name }));
      }
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should keep what a memory update does not name and refuse a strategy that is gone',
    async () => {
      // Arrange
      // An expiry under the documented 7 days, which the form cannot enter
      const created = await liveControlClient().send(
        new CreateMemoryCommand({
          name: underscoreName('lc_ac_saves'),
          description: 'First',
          eventExpiryDuration: 3,
          memoryStrategies: [{ semanticMemoryStrategy: { name: 'Facts' } }],
        }),
      );
      const id = created.memory?.id ?? '';
      const path = `/memories/${id}`;
      const readMemory = async () => (await sendLive(path)).body?.memory as MemoryDto;
      try {
        const active = await waitFor(readMemory, (memory) => memory.status === 'ACTIVE');
        const [{ id: strategyId = '', description = null, namespaces = [] } = {}] =
          active.strategies;
        const loaded = { description, namespaces };

        // Act
        const saved = await sendLive(path, 'PATCH', { description: 'Second' });
        const afterSave = await waitFor(readMemory, (memory) => memory.status === 'ACTIVE');
        const described = await sendLive(path, 'PATCH', {
          modifyStrategies: [{ id: strategyId, description: 'Changed', loaded }],
        });
        const afterDescribed = await waitFor(readMemory, (memory) => memory.status === 'ACTIVE');
        const outdated = await sendLive(path, 'PATCH', {
          modifyStrategies: [{ id: strategyId, namespaces: ['/mine/{actorId}'], loaded }],
        });
        await sendLive(path, 'PATCH', { deleteStrategyIds: [strategyId] });
        const refused = await sendLive(path, 'PATCH', {
          modifyStrategies: [{ id: strategyId, description: 'Changed' }],
        });

        // Assert
        expect(saved.status, JSON.stringify(saved.body)).toBe(HTTP_OK);
        expect(afterSave).toMatchObject({
          description: 'Second',
          eventExpiryDays: 3,
          strategies: [{ id: strategyId, name: 'Facts' }],
        });
        expect(described.status, JSON.stringify(described.body)).toBe(HTTP_OK);
        expect(afterDescribed.strategies).toMatchObject([{ description: 'Changed', namespaces }]);
        expect(outdated.status).toBe(HTTP_CONFLICT);
        expect(refused.status).toBe(HTTP_CONFLICT);
        expect(refused.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      } finally {
        await sendLive(path, 'DELETE');
      }
    },
    TEST_TIMEOUT_MS,
  );
});
