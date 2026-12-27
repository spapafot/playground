import {
  AdminInitiateAuthCommand,
  CognitoIdentityProviderClient,
  CreateUserPoolClientCommand,
  CreateUserPoolCommand,
  DeleteUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  CloudWatchLogsClient,
  CreateLogGroupCommand,
  DeleteLogGroupCommand,
  FilterLogEventsCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  CreateKeyCommand,
  GetKeyPolicyCommand,
  KMSClient,
  PutKeyPolicyCommand,
  ScheduleKeyDeletionCommand,
} from '@aws-sdk/client-kms';
import {
  CreateWebACLCommand,
  DeleteWebACLCommand,
  GetWebACLCommand,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { UserPoolDetail } from '../user-pool-mappers.js';

const PREFIX = 'lc-cog-security';
const PASSWORD = 'Lc-cog-Passw0rd!';
const BLOCKED_IP = '203.0.113.9';

const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const getCognito = clients.provider(
  'live-cog-security',
  (base) => new CognitoIdentityProviderClient(base),
);
const getLogs = clients.provider(
  'live-cog-security-logs',
  (base) => new CloudWatchLogsClient(base),
);
const getKms = clients.provider('live-cog-security-kms', (base) => new KMSClient(base));
const getWaf = clients.provider('live-cog-security-waf', (base) => new WAFV2Client(base));

describeLive('Cognito user pool security (live)', () => {
  const app = liveApp();
  const poolIds: string[] = [];
  let poolId = '';
  let clientId = '';

  async function call(method: string, path: string, body?: unknown) {
    const response = await app.request(`/api/cognito/${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  async function save(method: string, path: string, body?: unknown): Promise<void> {
    expect(await call(method, path, body)).toEqual({ status: 204, body: null });
  }

  async function createPool(): Promise<string> {
    const { UserPool } = await getCognito().send(
      new CreateUserPoolCommand({ PoolName: uniqueName(PREFIX), UserPoolTier: 'PLUS' }),
    );
    const id = UserPool?.Id ?? '';
    poolIds.push(id);
    return id;
  }

  async function signIn(ipAddress: string): Promise<void> {
    await getCognito().send(
      new AdminInitiateAuthCommand({
        UserPoolId: poolId,
        ClientId: clientId,
        AuthFlow: 'ADMIN_USER_PASSWORD_AUTH',
        AuthParameters: { USERNAME: 'ana', PASSWORD },
        ContextData: { IpAddress: ipAddress, ServerName: 'x', ServerPath: '/', HttpHeaders: [] },
      }),
    );
  }

  beforeAll(async () => {
    poolId = await createPool();
    const { UserPoolClient } = await getCognito().send(
      new CreateUserPoolClientCommand({
        UserPoolId: poolId,
        ClientName: PREFIX,
        ExplicitAuthFlows: ['ALLOW_ADMIN_USER_PASSWORD_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
      }),
    );
    clientId = UserPoolClient?.ClientId ?? '';
    await call('POST', `user-pools/${poolId}/users`, { userName: 'ana', invitation: 'NONE' });
    await save('POST', `user-pools/${poolId}/users/ana/password`, {
      password: PASSWORD,
      permanent: true,
    });
  });

  afterAll(async () => {
    for (const id of poolIds) {
      await getCognito()
        .send(new DeleteUserPoolCommand({ UserPoolId: id }))
        .catch(() => undefined);
    }
  });

  it('should block a sign-in from a blocked IP range once threat protection is enforced', async () => {
    // Arrange
    const pool = `user-pools/${poolId}`;
    await save('PUT', `${pool}/threat-protection`, { standardAuthMode: 'ENFORCED' });
    await save('PATCH', `${pool}/risk-settings`, {
      compromisedCredentials: { action: 'BLOCK', events: ['SIGN_IN'] },
      highRisk: { action: 'BLOCK', notify: false },
    });

    // Act
    await save('PATCH', `${pool}/risk-settings`, { blockedIpRanges: ['203.0.113.0/24'] });

    // Assert
    await expect(signIn(BLOCKED_IP)).rejects.toThrow(/security reasons/);
    await expect(signIn('198.51.100.1')).resolves.toBeUndefined();
    const { body } = await call('GET', `${pool}/risk-settings`);
    expect(body).toMatchObject({
      riskSettings: {
        compromisedCredentials: { action: 'BLOCK', events: ['SIGN_IN'] },
        lowRisk: null,
        highRisk: { action: 'BLOCK', notify: false },
        blockedIpRanges: ['203.0.113.0/24'],
      },
    });
    const detail = (await call('GET', pool)).body as { userPool: UserPoolDetail };
    expect(detail.userPool.threatProtection.standardAuthMode).toBe('ENFORCED');
  });

  it('should refuse a response that was built from an outdated one', async () => {
    const path = `user-pools/${poolId}/risk-settings`;
    const lowRisk = { action: 'NO_ACTION', notify: false };
    await save('PATCH', path, { lowRisk, loaded: {} });

    const outdated = { lowRisk: { ...lowRisk, notify: true }, loaded: { lowRisk: null } };

    expect(await call('PATCH', path, outdated)).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    await save('PATCH', path, { lowRisk: null, loaded: { lowRisk } });
  });

  it('should give an app client settings of its own and take them away again', async () => {
    const path = `user-pools/${poolId}/app-clients/${clientId}/risk-settings`;

    const before = await call('GET', path);
    await save('PATCH', path, { allowedIpRanges: ['203.0.113.0/24'] });
    const own = await call('GET', path);
    await save('DELETE', path);

    expect(before.body).toEqual({ riskSettings: null });
    expect(own.body).toMatchObject({ riskSettings: { allowedIpRanges: ['203.0.113.0/24'] } });
    expect(await call('GET', path)).toEqual(before);
  });

  it('should send the user activity to a log group', async () => {
    // Arrange
    const logGroupName = `/aws/vendedlogs/${uniqueName(PREFIX)}`;
    const arn = `arn:aws:logs:us-east-1:000000000000:log-group:${logGroupName}`;
    await getLogs().send(new CreateLogGroupCommand({ logGroupName }));
    const path = `user-pools/${poolId}/user-activity-logs`;
    const destination = { type: 'LOG_GROUP', arn };

    try {
      // Act
      await save('PUT', path, { destination });
      await save('PUT', `user-pools/${poolId}/threat-protection`, { standardAuthMode: 'AUDIT' });
      await signIn('198.51.100.1');
      const { events = [] } = await getLogs().send(new FilterLogEventsCommand({ logGroupName }));

      // Assert
      expect(await call('GET', path)).toEqual({
        status: 200,
        body: { userActivityLogs: { destination } },
      });
      expect(events.map((event) => event.message).join()).toContain('USER_AUTH_EVENTS');
      await save('PUT', path, { destination: null });
      expect((await call('GET', path)).body).toEqual({ userActivityLogs: { destination: null } });
    } finally {
      await getLogs().send(new DeleteLogGroupCommand({ logGroupName }));
    }
  });

  it('should leave the Plus plan only after threat protection is turned off', async () => {
    // Arrange
    const pool = `user-pools/${await createPool()}`;
    await save('PUT', `${pool}/threat-protection`, { standardAuthMode: 'ENFORCED' });

    // Act
    const refused = await call('PUT', `${pool}/feature-plan`, { tier: 'ESSENTIALS' });
    await save('PUT', `${pool}/threat-protection`, { standardAuthMode: 'OFF' });
    await save('PUT', `${pool}/feature-plan`, { tier: 'ESSENTIALS' });

    // Assert
    expect(refused.status).toBe(400);
    expect(refused.body).toMatchObject({
      error: { message: expect.stringContaining('Threat Protection') as string },
    });
    const { body } = await call('GET', pool);
    expect(body).toMatchObject({ userPool: { tier: 'ESSENTIALS' } });
  });

  it('should associate a web ACL and free it when the user pool is deleted', async () => {
    // Arrange
    const Name = uniqueName(PREFIX);
    const { Summary } = await getWaf().send(
      new CreateWebACLCommand({
        Name,
        Scope: 'REGIONAL',
        DefaultAction: { Allow: {} },
        VisibilityConfig: {
          SampledRequestsEnabled: false,
          CloudWatchMetricsEnabled: false,
          MetricName: Name,
        },
      }),
    );
    const id = await createPool();
    const path = `user-pools/${id}/web-acl`;

    // Act
    const before = await call('GET', path);
    await save('PUT', path, { webAclArn: Summary?.ARN });
    const associated = await call('GET', path);
    await save('DELETE', `user-pools/${id}`);

    // Assert
    expect(before.body).toEqual({ webAcl: null });
    expect(associated.body).toMatchObject({ webAcl: { name: Name, arn: Summary?.ARN } });
    expect((await call('GET', 'web-acls')).body).toMatchObject({
      webAcls: expect.arrayContaining([expect.objectContaining({ name: Name })]) as unknown,
    });
    const acl = { Name, Id: Summary?.Id, Scope: 'REGIONAL' } as const;
    const { LockToken } = await getWaf().send(new GetWebACLCommand(acl));
    await expect(
      getWaf().send(new DeleteWebACLCommand({ ...acl, LockToken })),
    ).resolves.toBeDefined();
  });

  it('should encrypt a pool with a key whose policy lets Cognito use it', async () => {
    // Arrange
    const { KeyMetadata: key } = await getKms().send(
      new CreateKeyCommand({ Description: uniqueName(PREFIX) }),
    );
    const KeyId = key?.KeyId ?? '';
    const path = `user-pools/${poolId}/encryption`;
    const customerKey = { keyType: 'CUSTOMER_MANAGED_KEY', kmsKeyArn: key?.Arn };

    try {
      // Act
      const refused = await call('PUT', path, customerKey);
      const { Policy = '{}' } = await getKms().send(new GetKeyPolicyCommand({ KeyId }));
      const policy = JSON.parse(Policy) as { Statement: unknown[] };
      policy.Statement.push({
        Effect: 'Allow',
        Principal: { Service: 'cognito-idp.amazonaws.com' },
        Action: ['kms:DescribeKey', 'kms:Decrypt', 'kms:GenerateDataKey*'],
        Resource: '*',
      });
      await getKms().send(new PutKeyPolicyCommand({ KeyId, Policy: JSON.stringify(policy) }));
      await save('PUT', path, customerKey);

      // Assert
      expect(refused.status).toBe(400);
      const detail = (await call('GET', `user-pools/${poolId}`)).body as {
        userPool: UserPoolDetail;
      };
      expect(detail.userPool.keyConfiguration).toEqual({
        keyType: 'CUSTOMER_MANAGED_KEY',
        kmsKeyArn: key?.Arn,
      });
      await save('PUT', path, { keyType: 'AWS_OWNED_KEY' });
    } finally {
      await getKms().send(new ScheduleKeyDeletionCommand({ KeyId, PendingWindowInDays: 7 }));
    }
  });
});
