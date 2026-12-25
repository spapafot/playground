import {
  CreateGatewayTargetCommand,
  GetGatewayTargetCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import { deleteLiveRole, liveControlClient, sendLive, waitFor } from '../agentcore-live-helpers.js';
import type { GatewayDto, TargetDto, TargetSummaryDto } from './gateways-service.js';

const PROVIDER_ARN =
  'arn:aws:bedrock-agentcore:us-east-1:000000000000:token-vault/default/oauth2credentialprovider/lc-ac';

describeLive('update of a gateway target', () => {
  const roleName = uniqueName('lc-ac-target');
  let gatewayId = '';

  function readTarget(id: string): Promise<TargetDto> {
    return waitFor(
      async () => {
        const { body } = await sendLive(`/gateways/${gatewayId}/targets/${id}`);
        return (body as unknown as { target: TargetDto }).target;
      },
      ({ status }) => status === 'READY' || status === 'FAILED',
    );
  }

  beforeAll(async () => {
    const role = await sendLive('/service-roles', 'POST', { roleName });
    const created = await sendLive('/gateways', 'POST', {
      name: uniqueName('lc-ac-target'),
      roleArn: (role.body as { role: { arn: string } }).role.arn,
      authorizer: { type: 'AWS_IAM' },
    });
    gatewayId = (created.body as unknown as { gateway: GatewayDto }).gateway.id;
    await waitFor(
      async () => {
        const { body } = await sendLive(`/gateways/${gatewayId}`);
        return (body as unknown as { gateway: GatewayDto }).gateway.status;
      },
      (status) => status === 'READY',
    );
  });

  afterAll(async () => {
    const targets = async () =>
      ((await sendLive(`/gateways/${gatewayId}/targets`)).body as { targets: TargetSummaryDto[] })
        .targets;
    for (const { id } of await targets()) {
      await sendLive(`/gateways/${gatewayId}/targets/${id}`, 'DELETE');
    }
    await waitFor(targets, ({ length }) => length === 0);
    await sendLive(`/gateways/${gatewayId}`, 'DELETE');
    await deleteLiveRole(roleName);
  });

  it('should keep the settings that Playground does not have', async () => {
    // Arrange
    const metadataConfiguration = { allowedRequestHeaders: ['x-tenant'] };
    const { targetId = '' } = await liveControlClient().send(
      new CreateGatewayTargetCommand({
        gatewayIdentifier: gatewayId,
        name: 'orders',
        description: 'Orders',
        targetConfiguration: { mcp: { openApiSchema: { inlinePayload: '{"openapi":"3.0.0"}' } } },
        credentialProviderConfigurations: [
          {
            credentialProviderType: 'OAUTH',
            credentialProvider: {
              oauthCredentialProvider: {
                providerArn: PROVIDER_ARN,
                scopes: ['read'],
                customParameters: { audience: 'orders' },
              },
            },
          },
        ],
        metadataConfiguration,
      }),
    );
    const opened = await readTarget(targetId);
    const path = `/gateways/${gatewayId}/targets/${targetId}`;

    // Act
    const saved = await sendLive(path, 'PATCH', {
      name: 'orders-2',
      description: '',
      configuration: { type: 'OPEN_API_SCHEMA', schema: '{"openapi":"3.1.0"}' },
      outboundAuth: { type: 'OAUTH', providerArn: PROVIDER_ARN, scopes: ['read', 'write'] },
      loaded: { configuration: opened.configuration, outboundAuth: opened.outboundAuth },
    });
    const { outboundAuth } = await readTarget(targetId);
    // The schema is the old one, although only the credentials are changed
    const outdated = await sendLive(path, 'PATCH', {
      outboundAuth: { type: 'OAUTH', providerArn: PROVIDER_ARN, scopes: [] },
      loaded: { configuration: opened.configuration, outboundAuth },
    });

    // Assert
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect(outdated.status).toBe(409);
    const stored = await liveControlClient().send(
      new GetGatewayTargetCommand({ gatewayIdentifier: gatewayId, targetId }),
    );
    expect(stored).toMatchObject({
      name: 'orders-2',
      targetConfiguration: { mcp: { openApiSchema: { inlinePayload: '{"openapi":"3.1.0"}' } } },
      metadataConfiguration,
    });
    expect(stored.description).toBeUndefined();
    expect(
      stored.credentialProviderConfigurations?.[0]?.credentialProvider?.oauthCredentialProvider,
    ).toMatchObject({ scopes: ['read', 'write'], customParameters: { audience: 'orders' } });
  });

  it('should save a target over one that was given another type elsewhere', async () => {
    // Arrange
    const control = liveControlClient();
    const { targetId = '' } = await control.send(
      new CreateGatewayTargetCommand({
        gatewayIdentifier: gatewayId,
        name: 'tools',
        targetConfiguration: { mcp: { mcpServer: { endpoint: 'https://example.com/mcp' } } },
      }),
    );
    const { configuration, outboundAuth } = await readTarget(targetId);

    // Act
    const saved = await sendLive(`/gateways/${gatewayId}/targets/${targetId}`, 'PATCH', {
      configuration: { type: 'OPEN_API_SCHEMA', schema: '{"openapi":"3.0.0"}' },
      outboundAuth: { type: 'OAUTH', providerArn: PROVIDER_ARN, scopes: ['read'] },
      loaded: { configuration, outboundAuth },
    });

    // Assert
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect(await readTarget(targetId)).toMatchObject({
      configuration: { type: 'OPEN_API_SCHEMA', endpoint: null },
      outboundAuth: [{ type: 'OAUTH', scopes: ['read'] }],
    });
  });
});
