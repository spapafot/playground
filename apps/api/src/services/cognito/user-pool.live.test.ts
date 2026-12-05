import {
  CognitoIdentityProviderClient,
  CreateUserPoolCommand,
  DeleteUserPoolCommand,
  DescribeUserPoolCommand,
  SetUserPoolMfaConfigCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import { updateUserPool } from './user-pool-update.js';

function emulatorClient(): CognitoIdentityProviderClient {
  const config = loadConfig();
  const session = new EmulatorConnection(config).getSession();
  return new CognitoIdentityProviderClient({
    endpoint: config.emulatorEndpoint,
    region: config.region,
    credentials: session.credentials,
    requestHandler: new NodeHttpHandler({ httpsAgent: session.httpsAgent }),
  });
}

describeLive('Cognito user pool detail and updates (live)', () => {
  const app = liveApp();
  let client: CognitoIdentityProviderClient;
  let poolId = '';

  beforeAll(async () => {
    client = emulatorClient();
    const created = await client.send(
      new CreateUserPoolCommand({
        PoolName: uniqueName('lc-cog-shared'),
        UsernameAttributes: ['email'],
        AutoVerifiedAttributes: ['email'],
        DeviceConfiguration: { ChallengeRequiredOnNewDevice: true },
      }),
    );
    poolId = created.UserPool?.Id ?? '';
  });

  afterAll(async () => {
    if (poolId) await client.send(new DeleteUserPoolCommand({ UserPoolId: poolId }));
  });

  it('should answer the pool detail with the emulator well-known URLs', async () => {
    const response = await app.request(`/api/cognito/user-pools/${poolId}`);
    const body = (await response.json()) as {
      userPool: { id: string; openIdConfigurationUrl: string };
    };

    expect(response.status).toBe(200);
    expect(body.userPool.id).toBe(poolId);
    expect(body.userPool.openIdConfigurationUrl).toContain(`/${poolId}/.well-known/`);
  });

  it('should answer 404 for a pool that does not exist', async () => {
    const response = await app.request('/api/cognito/user-pools/us-east-1_doesnotexist');

    expect(response.status).toBe(404);
  });

  it('should keep the other settings, MFA included, when one section is saved', async () => {
    // Arrange: TOTP MFA on, then a password policy change through the helper
    await client.send(
      new SetUserPoolMfaConfigCommand({
        UserPoolId: poolId,
        MfaConfiguration: 'ON',
        SoftwareTokenMfaConfiguration: { Enabled: true },
      }),
    );

    // Act
    await updateUserPool(client, poolId, {
      Policies: { PasswordPolicy: { MinimumLength: 12, TemporaryPasswordValidityDays: 3 } },
    });

    // Assert
    const { UserPool } = await client.send(new DescribeUserPoolCommand({ UserPoolId: poolId }));
    expect(UserPool?.Policies?.PasswordPolicy?.MinimumLength).toBe(12);
    expect(UserPool?.MfaConfiguration).toBe('ON');
    expect(UserPool?.DeviceConfiguration?.ChallengeRequiredOnNewDevice).toBe(true);
    expect(UserPool?.AutoVerifiedAttributes).toEqual(['email']);
  });

  it('should count the pool on the dashboard', async () => {
    const response = await app.request('/api/services');
    const body = (await response.json()) as {
      services: { id: string; resourceCount: number | null }[];
    };

    const cognito = body.services.find((service) => service.id === 'cognito');
    expect(cognito?.resourceCount).toBeGreaterThanOrEqual(1);
  });
});
