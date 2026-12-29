import https from 'node:https';
import {
  AdminInitiateAuthCommand,
  CognitoIdentityProviderClient,
  ConfirmDeviceCommand,
  CreateUserPoolClientCommand,
  CreateUserPoolCommand,
  DeleteUserPoolCommand,
  SignUpCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { DeleteRoleCommand, DeleteRolePolicyCommand, IAMClient } from '@aws-sdk/client-iam';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { CognitoGroup } from './groups-service.js';
import { IMPORT_ROLE_POLICY_NAME, type UserImportJob } from './import-jobs-service.js';
import type { UserAuthEventPage } from './user-events-service.js';
import type { CognitoUser, UserDevice, UserSession } from './users-service.js';

const PREFIX = 'lc-cog-users';
const PASSWORD = 'Lc-cog-Passw0rd!';
const CALLBACK_URL = 'https://localhost/callback';
const IMPORT_POLL_MS = 500;
const IMPORT_TIMEOUT_MS = 15_000;
const FINISHED_IMPORT_STATUSES = new Set(['Succeeded', 'Failed', 'Stopped', 'Expired']);

function emulatorClients(): { cognito: CognitoIdentityProviderClient; iam: IAMClient } {
  const config = loadConfig();
  const session = new EmulatorConnection(config).getSession();
  const base = {
    endpoint: config.emulatorEndpoint,
    region: config.region,
    credentials: session.credentials,
    requestHandler: new NodeHttpHandler({ httpsAgent: session.httpsAgent }),
  };
  return { cognito: new CognitoIdentityProviderClient(base), iam: new IAMClient(base) };
}

/** Signs in on the page that the emulator serves, and answers where it redirects to. */
interface PageAnswer {
  location: string | undefined;
  body: string;
}

function requestPage(path: string, form?: Record<string, string>): Promise<PageAnswer> {
  const { httpsAgent } = new EmulatorConnection(loadConfig()).getSession();
  return new Promise((resolve, reject) => {
    const request = https.request(
      new URL(path, loadConfig().emulatorEndpoint),
      {
        method: form ? 'POST' : 'GET',
        agent: httpsAgent,
        headers: form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {},
      },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (body += chunk));
        response.on('end', () => resolve({ location: response.headers.location, body }));
      },
    );
    request.on('error', reject);
    request.end(form && new URLSearchParams(form).toString());
  });
}

/** Signs in as a browser does: the page takes a form only with the token that it was shown with. */
async function postSignIn(path: string, userName: string): Promise<string | undefined> {
  const page = await requestPage(path);
  const token = /name="_csrf"[^>]*value="([^"]*)"/.exec(page.body)?.[1] ?? '';
  const answer = await requestPage(path, {
    _csrf: token,
    username: userName,
    password: PASSWORD,
  });
  return answer.location;
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

describeLive('Cognito users, groups and user import (live)', () => {
  const app = liveApp();
  const { cognito, iam } = emulatorClients();
  const poolIds: string[] = [];
  const roleNames: string[] = [];
  let emailPoolId = '';
  let namePoolId = '';
  let clientId = '';

  async function call(method: string, path: string, body?: unknown) {
    const response = await app.request(`/api/cognito/user-pools${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  async function createEmailUser(email: string): Promise<CognitoUser> {
    const response = await call('POST', `/${emailPoolId}/users`, {
      userName: email,
      email,
      emailVerified: true,
      invitation: 'NONE',
      temporaryPassword: PASSWORD,
    });
    expect(response.status).toBe(201);
    return (response.body as { user: CognitoUser }).user;
  }

  async function getUser(poolId: string, userName: string): Promise<CognitoUser> {
    const response = await call('GET', `/${poolId}/users/${encodeURIComponent(userName)}`);
    expect(response.status).toBe(200);
    return (response.body as { user: CognitoUser }).user;
  }

  beforeAll(async () => {
    const emailPool = await cognito.send(
      new CreateUserPoolCommand({
        PoolName: uniqueName(`${PREFIX}-email`),
        UsernameAttributes: ['email'],
        AutoVerifiedAttributes: ['email'],
        DeviceConfiguration: { ChallengeRequiredOnNewDevice: false },
      }),
    );
    emailPoolId = emailPool.UserPool?.Id ?? '';
    poolIds.push(emailPoolId);
    const namePool = await cognito.send(
      new CreateUserPoolCommand({
        PoolName: uniqueName(`${PREFIX}-name`),
        AliasAttributes: ['email'],
      }),
    );
    namePoolId = namePool.UserPool?.Id ?? '';
    poolIds.push(namePoolId);
    const client = await cognito.send(
      new CreateUserPoolClientCommand({ UserPoolId: namePoolId, ClientName: `${PREFIX}-client` }),
    );
    clientId = client.UserPoolClient?.ClientId ?? '';
  });

  afterAll(async () => {
    for (const poolId of poolIds) {
      await cognito.send(new DeleteUserPoolCommand({ UserPoolId: poolId })).catch(() => {});
    }
    for (const roleName of roleNames) {
      await iam
        .send(
          new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: IMPORT_ROLE_POLICY_NAME }),
        )
        .catch(() => {});
      await iam.send(new DeleteRoleCommand({ RoleName: roleName })).catch(() => {});
    }
  });

  describe('users', () => {
    it('should create a user whose user name is its sub in an email pool', async () => {
      const user = await createEmailUser(`${uniqueName(PREFIX)}@example.com`);

      expect(user.userName).toBe(user.sub);
      expect(user.emailVerified).toBe(true);
      expect(user.userStatus).toBe('FORCE_CHANGE_PASSWORD');
    });

    it('should answer 409 for an email that is already taken', async () => {
      const email = `${uniqueName(PREFIX)}@example.com`;
      await createEmailUser(email);

      const response = await call('POST', `/${emailPoolId}/users`, {
        userName: email,
        email,
        invitation: 'NONE',
      });

      expect(response.status).toBe(409);
    });

    it('should answer 400 for a temporary password the policy refuses', async () => {
      const response = await call('POST', `/${namePoolId}/users`, {
        userName: uniqueName(PREFIX),
        invitation: 'NONE',
        temporaryPassword: 'short',
      });

      expect(response.status).toBe(400);
    });

    it('should filter by prefix, by status and by confirmation status', async () => {
      const marker = uniqueName(`${PREFIX}-filter`);
      const user = await createEmailUser(`${marker}@example.com`);
      await call('POST', `/${emailPoolId}/users/${user.userName}/disable`);

      const byEmail = await call('GET', `/${emailPoolId}/users?property=email&value=${marker}`);
      const disabled = await call('GET', `/${emailPoolId}/users?property=status&value=disabled`);
      const forceChange = await call(
        'GET',
        `/${emailPoolId}/users?property=cognito:user_status&value=${encodeURIComponent('Force change password')}`,
      );
      const everyone = await call('GET', `/${emailPoolId}/users?property=email&value=`);

      const names = (response: { body: unknown }) =>
        (response.body as { users: CognitoUser[] }).users.map((candidate) => candidate.userName);
      expect(names(byEmail)).toEqual([user.userName]);
      expect(names(disabled)).toContain(user.userName);
      expect(names(forceChange)).toContain(user.userName);
      expect(names(everyone).length).toBeGreaterThan(1);
    });

    it('should find a value that holds a quote', async () => {
      const userName = uniqueName(PREFIX);
      await call('POST', `/${namePoolId}/users`, { userName, invitation: 'NONE' });
      await call('PUT', `/${namePoolId}/users/${userName}/attributes`, {
        attributes: [{ name: 'name', value: 'Ana "the admin"' }],
        removedAttributeNames: [],
      });

      const response = await call(
        'GET',
        `/${namePoolId}/users?property=name&value=${encodeURIComponent('Ana "the')}`,
      );

      expect(
        (response.body as { users: CognitoUser[] }).users.map((user) => user.userName),
      ).toEqual([userName]);
    });

    it('should read, update and delete a user whose name holds a slash', async () => {
      const userName = `${uniqueName(PREFIX)}/team`;
      const created = await call('POST', `/${namePoolId}/users`, { userName, invitation: 'NONE' });
      expect(created.status).toBe(201);
      const path = `/${namePoolId}/users/${encodeURIComponent(userName)}`;

      const update = await call('PUT', `${path}/attributes`, {
        attributes: [{ name: 'given_name', value: 'Team' }],
        removedAttributeNames: [],
      });
      const updated = await getUser(namePoolId, userName);
      const removal = await call('PUT', `${path}/attributes`, {
        attributes: [],
        removedAttributeNames: ['given_name'],
      });
      const afterRemoval = await getUser(namePoolId, userName);
      const deletion = await call('DELETE', path);
      const missing = await call('GET', path);

      expect(update.status).toBe(204);
      expect(updated.attributes).toContainEqual({ name: 'given_name', value: 'Team' });
      expect(removal.status).toBe(204);
      expect(afterRemoval.attributes.map((attribute) => attribute.name)).not.toContain(
        'given_name',
      );
      expect(deletion.status).toBe(204);
      expect(missing.status).toBe(404);
    });

    it('should refuse to change sub', async () => {
      const user = await createEmailUser(`${uniqueName(PREFIX)}@example.com`);

      const response = await call('PUT', `/${emailPoolId}/users/${user.userName}/attributes`, {
        attributes: [{ name: 'sub', value: 'other' }],
        removedAttributeNames: [],
      });

      expect(response.status).toBe(400);
    });

    it('should disable, enable, set and reset the password and sign the user out', async () => {
      const user = await createEmailUser(`${uniqueName(PREFIX)}@example.com`);
      const path = `/${emailPoolId}/users/${user.userName}`;

      expect((await call('POST', `${path}/disable`)).status).toBe(204);
      expect((await getUser(emailPoolId, user.userName)).enabled).toBe(false);
      expect((await call('POST', `${path}/enable`)).status).toBe(204);
      expect((await getUser(emailPoolId, user.userName)).enabled).toBe(true);
      expect(
        (await call('POST', `${path}/password`, { password: PASSWORD, permanent: true })).status,
      ).toBe(204);
      expect((await getUser(emailPoolId, user.userName)).userStatus).toBe('CONFIRMED');
      expect((await call('POST', `${path}/reset-password`)).status).toBe(204);
      expect((await getUser(emailPoolId, user.userName)).userStatus).toBe('RESET_REQUIRED');
      expect((await call('POST', `${path}/global-sign-out`)).status).toBe(204);
    });

    it('should confirm a user who signed up', async () => {
      const userName = uniqueName(PREFIX);
      await cognito.send(
        new SignUpCommand({ ClientId: clientId, Username: userName, Password: PASSWORD }),
      );
      expect((await getUser(namePoolId, userName)).userStatus).toBe('UNCONFIRMED');

      const response = await call('POST', `/${namePoolId}/users/${userName}/confirm`);

      expect(response.status).toBe(204);
      expect((await getUser(namePoolId, userName)).userStatus).toBe('CONFIRMED');
    });

    it('should list devices only in a pool that tracks them', async () => {
      const user = await createEmailUser(`${uniqueName(PREFIX)}@example.com`);
      const otherName = uniqueName(PREFIX);
      await call('POST', `/${namePoolId}/users`, { userName: otherName, invitation: 'NONE' });

      const tracked = await call('GET', `/${emailPoolId}/users/${user.userName}/devices`);
      const untracked = await call('GET', `/${namePoolId}/users/${otherName}/devices`);

      expect(tracked).toEqual({ status: 200, body: { devices: [] as UserDevice[] } });
      expect(untracked.status).toBe(400);
    });

    it('should remember and forget a device and take feedback about a sign-in', async () => {
      // Arrange
      const pool = await cognito.send(
        new CreateUserPoolCommand({
          PoolName: uniqueName(`${PREFIX}-plus`),
          UserPoolTier: 'PLUS',
          UserPoolAddOns: { AdvancedSecurityMode: 'AUDIT' },
          DeviceConfiguration: { DeviceOnlyRememberedOnUserPrompt: true },
        }),
      );
      const poolId = pool.UserPool?.Id ?? '';
      poolIds.push(poolId);
      const client = await cognito.send(
        new CreateUserPoolClientCommand({
          UserPoolId: poolId,
          ClientName: `${PREFIX}-plus`,
          ExplicitAuthFlows: ['ALLOW_ADMIN_USER_PASSWORD_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
        }),
      );
      const userName = uniqueName(PREFIX);
      const userPath = `/${poolId}/users/${userName}`;
      await call('POST', `/${poolId}/users`, { userName, invitation: 'NONE' });
      await call('POST', `${userPath}/password`, { password: PASSWORD, permanent: true });
      const { AuthenticationResult: tokens } = await cognito.send(
        new AdminInitiateAuthCommand({
          UserPoolId: poolId,
          ClientId: client.UserPoolClient?.ClientId,
          AuthFlow: 'ADMIN_USER_PASSWORD_AUTH',
          AuthParameters: { USERNAME: userName, PASSWORD },
        }),
      );
      const deviceKey = tokens?.NewDeviceMetadata?.DeviceKey ?? '';
      await cognito.send(
        new ConfirmDeviceCommand({
          AccessToken: tokens?.AccessToken,
          DeviceKey: deviceKey,
          DeviceName: 'Laptop',
          DeviceSecretVerifierConfig: {
            PasswordVerifier: Buffer.alloc(384, 7).toString('base64'),
            Salt: Buffer.alloc(16, 3).toString('base64'),
          },
        }),
      );
      const listDevices = async () =>
        ((await call('GET', `${userPath}/devices`)).body as { devices: UserDevice[] }).devices;
      const listEvents = async () =>
        (await call('GET', `${userPath}/auth-events`)).body as UserAuthEventPage;

      // Act
      const before = await listDevices();
      const devicePath = `${userPath}/devices/${deviceKey}`;
      const remembered = await call('PUT', devicePath, { isRemembered: true });
      const after = await listDevices();
      const forgotten = await call('DELETE', devicePath);
      const [event] = (await listEvents()).authEvents;
      const feedback = await call('PUT', `${userPath}/auth-events/${event?.eventId}/feedback`, {
        feedback: 'Invalid',
      });

      // Assert
      expect(before).toMatchObject([{ deviceKey, deviceName: 'Laptop', isRemembered: false }]);
      expect([remembered.status, forgotten.status, feedback.status]).toEqual([204, 204, 204]);
      expect(after).toMatchObject([{ isRemembered: true }]);
      expect(await listDevices()).toEqual([]);
      expect(event).toMatchObject({ eventType: 'SignIn', eventResponse: 'Pass' });
      expect((await listEvents()).authEvents[0]?.feedback).toMatchObject({ value: 'Invalid' });
    });

    // The user event history says this about the emulator
    it('should log a sign-in with the API but none on the sign-in page of the emulator', async () => {
      // Arrange
      const pool = await cognito.send(
        new CreateUserPoolCommand({
          PoolName: uniqueName(`${PREFIX}-events`),
          UserPoolTier: 'PLUS',
          UserPoolAddOns: { AdvancedSecurityMode: 'ENFORCED' },
        }),
      );
      const poolId = pool.UserPool?.Id ?? '';
      poolIds.push(poolId);
      const { UserPoolClient: client } = await cognito.send(
        new CreateUserPoolClientCommand({
          UserPoolId: poolId,
          ClientName: `${PREFIX}-events`,
          ExplicitAuthFlows: ['ALLOW_ADMIN_USER_PASSWORD_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
          SupportedIdentityProviders: ['COGNITO'],
          CallbackURLs: [CALLBACK_URL],
          AllowedOAuthFlows: ['code'],
          AllowedOAuthScopes: ['openid'],
          AllowedOAuthFlowsUserPoolClient: true,
        }),
      );
      const domain = uniqueName(PREFIX);
      await call('POST', `/${poolId}/domain`, { prefix: domain, managedLoginVersion: 1 });
      const userName = uniqueName(PREFIX);
      const userPath = `/${poolId}/users/${userName}`;
      await call('POST', `/${poolId}/users`, { userName, invitation: 'NONE' });
      await call('POST', `${userPath}/password`, { password: PASSWORD, permanent: true });
      const countEvents = async () =>
        ((await call('GET', `${userPath}/auth-events`)).body as UserAuthEventPage).authEvents
          .length;

      // Act
      const query = new URLSearchParams({
        client_id: client?.ClientId ?? '',
        response_type: 'code',
        scope: 'openid',
        redirect_uri: CALLBACK_URL,
      });
      const redirect = await postSignIn(`/${domain}/login?${query.toString()}`, userName);
      const afterPage = await countEvents();
      await cognito.send(
        new AdminInitiateAuthCommand({
          UserPoolId: poolId,
          ClientId: client?.ClientId,
          AuthFlow: 'ADMIN_USER_PASSWORD_AUTH',
          AuthParameters: { USERNAME: userName, PASSWORD },
        }),
      );
      const afterApi = await countEvents();
      await call('DELETE', `/${poolId}/domain`);

      // Assert
      expect(redirect).toMatch(/^https:\/\/localhost\/callback\?code=/);
      expect([afterPage, afterApi]).toEqual([0, 1]);
    });

    it('should list the sessions of a user and revoke one while the pool tracks them', async () => {
      // Arrange
      const pool = await cognito.send(
        new CreateUserPoolCommand({
          PoolName: uniqueName(`${PREFIX}-sessions`),
          UserPoolTier: 'ESSENTIALS',
        }),
      );
      const poolId = pool.UserPool?.Id ?? '';
      poolIds.push(poolId);
      const { UserPoolClient: client } = await cognito.send(
        new CreateUserPoolClientCommand({
          UserPoolId: poolId,
          ClientName: `${PREFIX}-sessions`,
          ExplicitAuthFlows: ['ALLOW_ADMIN_USER_PASSWORD_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
        }),
      );
      const userName = uniqueName(PREFIX);
      const userPath = `/${poolId}/users/${userName}`;
      await call('POST', `/${poolId}/users`, { userName, invitation: 'NONE' });
      await call('POST', `${userPath}/password`, { password: PASSWORD, permanent: true });
      const untracked = await call('GET', `${userPath}/sessions`);
      await call('PUT', `/${poolId}/session-tracking`, { isEnabled: true });
      await cognito.send(
        new AdminInitiateAuthCommand({
          UserPoolId: poolId,
          ClientId: client?.ClientId,
          AuthFlow: 'ADMIN_USER_PASSWORD_AUTH',
          AuthParameters: { USERNAME: userName, PASSWORD },
        }),
      );

      // Act
      const listed = (await call('GET', `${userPath}/sessions`)).body as {
        sessions: UserSession[];
      };
      const sessionPath = `${userPath}/sessions/${listed.sessions[0]?.sessionId ?? ''}`;
      const revoked = await call('DELETE', sessionPath);
      const again = await call('DELETE', sessionPath);

      // Assert
      expect(untracked.status).toBe(400);
      expect(listed.sessions).toMatchObject([{ type: 'TOKEN', clientId: client?.ClientId }]);
      expect([revoked.status, again.status]).toEqual([204, 404]);
      expect((await call('GET', `${userPath}/sessions`)).body).toEqual({ sessions: [] });
    });

    it('should answer 404 for a user that does not exist', async () => {
      const response = await call('GET', `/${emailPoolId}/users/nobody-${uniqueName(PREFIX)}`);

      expect(response.status).toBe(404);
    });
  });

  describe('groups', () => {
    it('should create, update, fill, empty and delete a group', async () => {
      const groupName = uniqueName(`${PREFIX}-group`);
      const userName = uniqueName(PREFIX);
      await call('POST', `/${namePoolId}/users`, { userName, invitation: 'NONE' });
      const groupPath = `/${namePoolId}/groups/${groupName}`;

      const created = await call('POST', `/${namePoolId}/groups`, {
        groupName,
        description: 'Admins',
        precedence: 2,
      });
      const duplicate = await call('POST', `/${namePoolId}/groups`, { groupName });
      const updated = await call('PUT', groupPath, { description: 'Administrators' });
      const listed = await call('GET', `/${namePoolId}/groups`);
      const added = await call('PUT', `${groupPath}/members/${userName}`);
      const members = await call('GET', `${groupPath}/members`);
      const userGroups = await call('GET', `/${namePoolId}/users/${userName}/groups`);
      const removed = await call('DELETE', `${groupPath}/members/${userName}`);
      const membersAfter = await call('GET', `${groupPath}/members`);
      const deleted = await call('DELETE', groupPath);
      const missing = await call('GET', groupPath);

      expect(created.status).toBe(201);
      expect(duplicate.status).toBe(409);
      expect((updated.body as { group: CognitoGroup }).group).toMatchObject({
        groupName,
        description: 'Administrators',
        precedence: 2,
      });
      expect(
        (listed.body as { groups: CognitoGroup[] }).groups.map((group) => group.groupName),
      ).toContain(groupName);
      expect(added.status).toBe(204);
      expect((members.body as { users: CognitoUser[] }).users.map((user) => user.userName)).toEqual(
        [userName],
      );
      expect(
        (userGroups.body as { groups: CognitoGroup[] }).groups.map((group) => group.groupName),
      ).toEqual([groupName]);
      expect(removed.status).toBe(204);
      expect((membersAfter.body as { users: CognitoUser[] }).users).toEqual([]);
      expect(deleted.status).toBe(204);
      expect(missing.status).toBe(404);
    });
  });

  describe('user import', () => {
    it('should create a role, import two users and refuse to stop a finished job', async () => {
      const roleName = uniqueName(`${PREFIX}-import`);
      const role = await call('POST', `/${namePoolId}/import-roles`, { roleName });
      expect(role.status).toBe(201);
      roleNames.push(roleName);
      const roleArn = (role.body as { role: { arn: string } }).role.arn;
      const header = await call('GET', `/${namePoolId}/csv-header`);
      const columns = (header.body as { csvHeader: string[] }).csvHeader;
      const imported = [uniqueName(`${PREFIX}-imp1`), uniqueName(`${PREFIX}-imp2`)];
      const rows = imported.map((userName) =>
        columns
          .map(
            (column) =>
              ({
                password_hash: '$2b$10$abcdefghijklmnopqrstuuJ9Q5mZ1xq0wq7o8y9z0A1B2C3D4E5F6',
                'cognito:username': userName,
                email: `${userName}@example.com`,
                email_verified: 'true',
                'cognito:mfa_enabled': 'false',
              })[column] ?? '',
          )
          .join(','),
      );
      const csv = `${columns.join(',')}\n${rows.join('\n')}\n`;

      const created = await call('POST', `/${namePoolId}/import-jobs`, {
        jobName: uniqueName(`${PREFIX}-job`),
        cloudWatchLogsRoleArn: roleArn,
        csv,
        passwordHashingAlgorithm: 'BCRYPT',
      });
      const job = (created.body as { importJob: UserImportJob }).importJob;
      const started = await call('POST', `/${namePoolId}/import-jobs/${job.jobId}/start`);
      let current = (started.body as { importJob: UserImportJob }).importJob;
      const deadline = Date.now() + IMPORT_TIMEOUT_MS;
      while (!FINISHED_IMPORT_STATUSES.has(current.status) && Date.now() < deadline) {
        await sleep(IMPORT_POLL_MS);
        const list = await call('GET', `/${namePoolId}/import-jobs`);
        current =
          (list.body as { importJobs: UserImportJob[] }).importJobs.find(
            (candidate) => candidate.jobId === job.jobId,
          ) ?? current;
      }
      const stop = await call('POST', `/${namePoolId}/import-jobs/${job.jobId}/stop`);
      const firstUser = await getUser(namePoolId, imported[0] ?? '');

      expect(columns).toContain('cognito:username');
      expect(created.status).toBe(201);
      expect(job.status).toBe('Created');
      expect(started.status).toBe(200);
      expect(current).toMatchObject({
        status: 'Succeeded',
        importedUsers: 2,
        failedUsers: 0,
        passwordHashingAlgorithm: 'BCRYPT',
      });
      expect(stop.status).toBe(400);
      expect(firstUser.userStatus).toBe('RESET_REQUIRED');
    });

    it('should answer 400 for a malformed import job ID', async () => {
      const response = await call('POST', `/${namePoolId}/import-jobs/not-a-job/start`);

      expect(response.status).toBe(400);
    });
  });
});
