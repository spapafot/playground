import {
  CognitoIdentityClient,
  GetCredentialsForIdentityCommand,
  GetIdCommand,
  GetOpenIdTokenForDeveloperIdentityCommand,
  UpdateIdentityPoolCommand,
} from '@aws-sdk/client-cognito-identity';
import {
  AdminCreateUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  CreateUserPoolClientCommand,
  CreateUserPoolCommand,
  DeleteUserPoolCommand,
  InitiateAuthCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { afterAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { IdentityPoolDetail } from './identity-pool-model.js';

const PREFIX = 'lc-cog-idp';
const CLIENT_ID = '1example23456789';
const USER_POOL_ID = 'us-east-1_LcCogTest';
const COGNITO_KEY = `cognito-idp.us-east-1.amazonaws.com/${USER_POOL_ID}:${CLIENT_ID}`;
const OIDC_ARN = 'arn:aws:iam::000000000000:oidc-provider/idp.example.com';
const SAML_ARN = 'arn:aws:iam::000000000000:saml-provider/lc-cog-saml';
const OTHER_ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-cog-other';
const INACTIVE = { mode: 'inactive', tags: {} };
const RULES = {
  type: 'Rules',
  ambiguousRoleResolution: 'Deny',
  rules: [{ claim: 'team', matchType: 'StartsWith', value: 'dev', roleArn: OTHER_ROLE_ARN }],
};

function clientSettings() {
  const config = loadConfig();
  const session = new EmulatorConnection(config).getSession();
  return {
    endpoint: config.emulatorEndpoint,
    region: config.region,
    credentials: session.credentials,
    requestHandler: new NodeHttpHandler({ httpsAgent: session.httpsAgent }),
  };
}

function emulatorClient(): CognitoIdentityClient {
  return new CognitoIdentityClient(clientSettings());
}

/** A user pool with one signed-in user, and what an identity pool needs to trust it. */
async function signInToNewUserPool(cognito: CognitoIdentityProviderClient) {
  const { UserPool } = await cognito.send(
    new CreateUserPoolCommand({ PoolName: uniqueName(PREFIX) }),
  );
  const userPoolId = UserPool?.Id ?? '';
  const { UserPoolClient } = await cognito.send(
    new CreateUserPoolClientCommand({
      UserPoolId: userPoolId,
      ClientName: uniqueName(PREFIX),
      ExplicitAuthFlows: ['ALLOW_USER_PASSWORD_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
    }),
  );
  const clientId = UserPoolClient?.ClientId ?? '';
  const Username = uniqueName(`${PREFIX}-user`);
  const Password = 'Lc-cog-test-1';
  await cognito.send(new AdminCreateUserCommand({ UserPoolId: userPoolId, Username }));
  await cognito.send(
    new AdminSetUserPasswordCommand({
      UserPoolId: userPoolId,
      Username,
      Password,
      Permanent: true,
    }),
  );
  const { AuthenticationResult } = await cognito.send(
    new InitiateAuthCommand({
      ClientId: clientId,
      AuthFlow: 'USER_PASSWORD_AUTH',
      AuthParameters: { USERNAME: Username, PASSWORD: Password },
    }),
  );
  const providerName = `cognito-idp.us-east-1.amazonaws.com/${userPoolId}`;
  return { userPoolId, clientId, logins: { [providerName]: AuthenticationResult?.IdToken ?? '' } };
}

describeLive('Cognito identity pools (live)', () => {
  const app = liveApp();
  const poolIds: string[] = [];
  const roleNames: string[] = [];

  function send(method: string, path: string, body?: unknown): Promise<Response> {
    return Promise.resolve(
      app.request(`/api${path}`, {
        method,
        ...(body === undefined
          ? {}
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      }),
    );
  }

  async function save(method: string, path: string, body?: unknown, status = 204): Promise<void> {
    const response = await send(method, `/cognito/identity-pools/${path}`, body);
    expect({ status: response.status, text: response.ok ? '' : await response.text() }).toEqual({
      status,
      text: '',
    });
  }

  function newRoleName(): string {
    const roleName = uniqueName(`${PREFIX}-role`);
    roleNames.push(roleName);
    return roleName;
  }

  async function createPool(overrides: Record<string, unknown> = {}): Promise<string> {
    const response = await send('POST', '/cognito/identity-pools', {
      name: uniqueName(PREFIX),
      allowUnauthenticatedIdentities: false,
      allowClassicFlow: false,
      providers: [],
      tags: {},
      ...overrides,
    });
    const text = await response.text();
    expect({ status: response.status, text }).toMatchObject({ status: 201 });
    const { identityPool } = JSON.parse(text) as { identityPool: { id: string } };
    poolIds.push(identityPool.id);
    return identityPool.id;
  }

  async function readPool(id: string): Promise<IdentityPoolDetail> {
    const response = await send('GET', `/cognito/identity-pools/${id}`);
    expect(response.status).toBe(200);
    return ((await response.json()) as { identityPool: IdentityPoolDetail }).identityPool;
  }

  function providerPath(id: string, key: string): string {
    return `${id}/providers/${encodeURIComponent(key)}`;
  }

  afterAll(async () => {
    for (const id of poolIds) await send('DELETE', `/cognito/identity-pools/${id}`);
    for (const roleName of roleNames) await send('DELETE', `/iam/roles/${roleName}`);
  });

  it('should create a pool with default roles, providers and mappings', async () => {
    const authenticated = newRoleName();
    const guest = newRoleName();
    const id = await createPool({
      allowUnauthenticatedIdentities: true,
      authenticatedRole: { mode: 'new', roleName: authenticated },
      unauthenticatedRole: { mode: 'new', roleName: guest },
      providers: [
        {
          kind: 'cognito',
          userPoolId: USER_POOL_ID,
          clientId: CLIENT_ID,
          roleMapping: { type: 'Token', ambiguousRoleResolution: 'AuthenticatedRole', rules: [] },
          claimMapping: { mode: 'default', tags: {} },
        },
        { kind: 'twitter', appId: 'consumer-key', consumerSecret: 'consumer-secret' },
        { kind: 'oidc', arn: OIDC_ARN, roleMapping: RULES },
        { kind: 'saml', arn: SAML_ARN, claimMapping: { mode: 'custom', tags: { team: 'group' } } },
        { kind: 'developer', developerProviderName: 'login.lc-cog' },
      ],
      tags: { stage: 'test' },
    });

    const pool = await readPool(id);

    expect(pool).toMatchObject({
      id,
      allowUnauthenticatedIdentities: true,
      allowClassicFlow: false,
      authenticatedRoleArn: `arn:aws:iam::000000000000:role/service-role/${authenticated}`,
      unauthenticatedRoleArn: `arn:aws:iam::000000000000:role/service-role/${guest}`,
      tags: { stage: 'test' },
    });
    expect(pool.providers).toMatchObject([
      { key: COGNITO_KEY, roleMapping: { type: 'Token' }, claimMapping: { mode: 'default' } },
      { kind: 'twitter', appId: 'consumer-key', roleMapping: null, claimMapping: INACTIVE },
      { key: OIDC_ARN, roleMapping: RULES },
      { key: SAML_ARN, claimMapping: { mode: 'custom', tags: { team: 'group' } } },
      { kind: 'developer', developerProviderName: 'login.lc-cog' },
    ]);
    expect(JSON.stringify(pool)).not.toContain('consumer-secret');
    const list = await send('GET', '/cognito/identity-pools');
    expect(await list.json()).toMatchObject({
      identityPools: expect.arrayContaining([{ id, name: pool.name }]) as unknown,
    });
  });

  it('should give signed-in users credentials with a default role and a claim mapping', async () => {
    // Arrange
    const cognito = new CognitoIdentityProviderClient(clientSettings());
    const { userPoolId, clientId, logins } = await signInToNewUserPool(cognito);
    const identity = emulatorClient();
    const claimMapping = { mode: 'default', tags: {} };
    const provider = { kind: 'cognito', userPoolId, clientId, claimMapping };
    const wizardPool = await createPool({
      authenticatedRole: { mode: 'new', roleName: newRoleName() },
      providers: [provider],
    });
    const editedPool = await createPool({
      authenticatedRole: { mode: 'existing', roleArn: OTHER_ROLE_ARN },
      providers: [provider],
    });
    await save('PUT', `${editedPool}/authenticated-access`, {
      role: { mode: 'new', roleName: newRoleName() },
    });

    try {
      for (const IdentityPoolId of [wizardPool, editedPool]) {
        // Act
        const { IdentityId } = await identity.send(
          new GetIdCommand({ IdentityPoolId, Logins: logins }),
        );
        const { Credentials } = await identity.send(
          new GetCredentialsForIdentityCommand({ IdentityId, Logins: logins }),
        );

        // Assert
        expect(Credentials?.AccessKeyId).toBeTruthy();
      }
    } finally {
      await cognito.send(new DeleteUserPoolCommand({ UserPoolId: userPoolId }));
    }
  });

  it('should keep guest access off when it was turned off elsewhere', async () => {
    const id = await createPool({
      allowUnauthenticatedIdentities: true,
      unauthenticatedRole: { mode: 'existing', roleArn: OTHER_ROLE_ARN },
    });
    const opened = await readPool(id);
    await emulatorClient().send(
      new UpdateIdentityPoolCommand({
        IdentityPoolId: id,
        IdentityPoolName: opened.name,
        AllowUnauthenticatedIdentities: false,
      }),
    );

    await save('PUT', `${id}/guest-access`, {
      role: { mode: 'existing', roleArn: `${OTHER_ROLE_ARN}-2` },
    });
    const oldRole = await send('PUT', `/cognito/identity-pools/${id}/guest-access`, {
      active: true,
      loadedRoleArn: opened.unauthenticatedRoleArn,
    });

    expect(oldRole.status).toBe(409);
    expect(await readPool(id)).toMatchObject({
      allowUnauthenticatedIdentities: false,
      unauthenticatedRoleArn: `${OTHER_ROLE_ARN}-2`,
    });
  });

  it('should leave no pool behind when a role cannot be created', async () => {
    const roleName = newRoleName();
    await createPool({ authenticatedRole: { mode: 'new', roleName } });
    const name = uniqueName(`${PREFIX}-failed`);

    const response = await send('POST', '/cognito/identity-pools', {
      name,
      allowUnauthenticatedIdentities: false,
      allowClassicFlow: false,
      authenticatedRole: { mode: 'new', roleName },
      providers: [],
      tags: {},
    });

    expect(response.status).toBe(409);
    const list = await (await send('GET', '/cognito/identity-pools')).text();
    expect(list).not.toContain(name);
  });

  it('should keep every other setting when one is saved', async () => {
    const id = await createPool({
      authenticatedRole: { mode: 'existing', roleArn: OTHER_ROLE_ARN },
      providers: [
        { kind: 'google', appId: 'google-app', roleMapping: RULES },
        { kind: 'twitter', appId: 'consumer-key', consumerSecret: 'consumer-secret' },
      ],
      tags: { stage: 'test' },
    });
    const before = await readPool(id);

    await save('PATCH', id, { name: `${before.name} new` });
    await save('PUT', `${id}/guest-access`, {
      active: true,
      role: { mode: 'existing', roleArn: OTHER_ROLE_ARN },
    });
    await save('PATCH', providerPath(id, 'api.twitter.com'), {
      appId: 'new-key',
      consumerSecret: 'new-secret',
    });
    await save('PUT', `${id}/tags`, { tags: { team: 'one' }, loaded: { stage: 'test' } });

    expect(await readPool(id)).toEqual({
      ...before,
      name: `${before.name} new`,
      allowUnauthenticatedIdentities: true,
      unauthenticatedRoleArn: OTHER_ROLE_ARN,
      providers: [before.providers[0], { ...before.providers[1], appId: 'new-key' }],
      tags: { team: 'one' },
    });
  });

  it('should remove a provider with its mappings and keep the roles editable', async () => {
    const id = await createPool({
      authenticatedRole: { mode: 'existing', roleArn: OTHER_ROLE_ARN },
      providers: [
        {
          kind: 'oidc',
          arn: OIDC_ARN,
          roleMapping: RULES,
          claimMapping: { mode: 'default', tags: {} },
        },
      ],
    });

    await save('DELETE', providerPath(id, OIDC_ARN));
    await save('PUT', `${id}/authenticated-access`, {
      role: { mode: 'existing', roleArn: `${OTHER_ROLE_ARN}-2` },
    });
    await save('POST', `${id}/providers`, { kind: 'oidc', arn: OIDC_ARN }, 201);

    expect(await readPool(id)).toMatchObject({
      authenticatedRoleArn: `${OTHER_ROLE_ARN}-2`,
      providers: [{ key: OIDC_ARN, roleMapping: null, claimMapping: INACTIVE }],
    });
  });

  it('should refuse mappings built from an older state', async () => {
    const id = await createPool({ providers: [{ kind: 'saml', arn: SAML_ARN }] });
    const path = providerPath(id, SAML_ARN);
    await save('PUT', `${path}/role-mapping`, { roleMapping: RULES, loaded: null });
    await save('PUT', `${path}/claim-mapping`, {
      claimMapping: { mode: 'default', tags: {} },
      loaded: INACTIVE,
    });

    const roles = await send('PUT', `/cognito/identity-pools/${path}/role-mapping`, {
      roleMapping: null,
      loaded: null,
    });
    const claims = await send('PUT', `/cognito/identity-pools/${path}/claim-mapping`, {
      claimMapping: { mode: 'custom', tags: { team: 'group' } },
      loaded: INACTIVE,
    });

    expect([roles.status, claims.status]).toEqual([409, 409]);
    expect((await readPool(id)).providers).toMatchObject([
      { roleMapping: RULES, claimMapping: { mode: 'default' } },
    ]);
  });

  it('should answer 404 for a pool that does not exist', async () => {
    const response = await send(
      'GET',
      '/cognito/identity-pools/us-east-1:00000000-0000-4000-8000-000000000000',
    );

    expect(response.status).toBe(404);
  });

  describe('identities', () => {
    it('should list, describe and delete the identities of an app', async () => {
      const developerProviderName = 'login.lc-cog';
      const id = await createPool({
        allowUnauthenticatedIdentities: true,
        providers: [{ kind: 'developer', developerProviderName }],
      });
      const client = emulatorClient();
      const guest = await client.send(new GetIdCommand({ IdentityPoolId: id }));
      const developer = await client.send(
        new GetOpenIdTokenForDeveloperIdentityCommand({
          IdentityPoolId: id,
          Logins: { [developerProviderName]: 'lc-cog-user' },
        }),
      );
      const path = `/cognito/identity-pools/${id}/identities`;

      const list = (await (await send('GET', path)).json()) as { identities: { id: string }[] };
      const detail = await send('GET', `${path}/${developer.IdentityId}`);
      const deleted = await send('POST', `${path}/delete`, { identityIds: [guest.IdentityId] });

      expect(list.identities.map((identity) => identity.id).sort()).toEqual(
        [guest.IdentityId, developer.IdentityId].sort(),
      );
      expect(await detail.json()).toMatchObject({
        identity: {
          id: developer.IdentityId,
          logins: [developerProviderName],
          developerUserIdentifiers: ['lc-cog-user'],
        },
      });
      expect(await deleted.json()).toEqual({ unprocessedIdentityIds: [] });
      expect(await (await send('GET', path)).json()).toMatchObject({
        identities: [{ id: developer.IdentityId }],
      });
    });

    it('should list no identities in a new pool and delete it', async () => {
      const id = await createPool();
      const response = await send('GET', `/cognito/identity-pools/${id}/identities`);

      expect(await response.json()).toEqual({ identities: [], nextToken: null });
      await save('DELETE', id);
      expect((await send('GET', `/cognito/identity-pools/${id}`)).status).toBe(404);
    });
  });
});
