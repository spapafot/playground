import {
  CreateAgentRuntimeCommand,
  CreateAgentRuntimeEndpointCommand,
  type CreateAgentRuntimeRequest,
  DeleteAgentRuntimeCommand,
  DeleteAgentRuntimeEndpointCommand,
  GetAgentRuntimeCommand,
  GetAgentRuntimeEndpointCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../test/live-emulator.js';
import {
  deleteLiveRole,
  liveControlClient,
  sendLive,
  underscoreName,
  waitFor,
} from './agentcore-live-helpers.js';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const TEST_TIMEOUT_MS = 60_000;
const IMAGE_V1 = '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-ac-saves:v1';
const IMAGE_V2 = '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-ac-saves:v2';
const DISCOVERY_URL = 'https://idp.example.com/.well-known/openid-configuration';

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
            customClaims: [
              {
                inboundTokenClaimName: 'team',
                inboundTokenClaimValueType: 'STRING',
                authorizingClaimMatchValue: {
                  claimMatchValue: { matchValueString: 'support' },
                  claimMatchOperator: 'EQUALS',
                },
              },
            ],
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
          containerUri: IMAGE_V2,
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
});
