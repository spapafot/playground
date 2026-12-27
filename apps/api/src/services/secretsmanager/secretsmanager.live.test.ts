import { CloudWatchLogsClient, DeleteLogGroupCommand } from '@aws-sdk/client-cloudwatch-logs';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import {
  AddPermissionCommand,
  CreateFunctionCommand,
  DeleteFunctionCommand,
  GetFunctionConfigurationCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import { CreateDBInstanceCommand, DeleteDBInstanceCommand, RDSClient } from '@aws-sdk/client-rds';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { strToU8, zipSync } from 'fflate';
import { afterAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { EncryptionKeyDto } from './lookups-service.js';
import type {
  RotationSettingsDto,
  SecretDetail,
  SecretSummary,
  SecretValueDto,
  SecretVersionDto,
} from './secretsmanager-service.js';

const PREFIX = 'lc-sm-live';
const ACCOUNT = '000000000000';
const POLL_INTERVAL_MS = 300;
const POLL_ATTEMPTS = 30;
// A standard rotation function: the emulator's Node.js runtime bundles the SDK and reaches the
// emulator with the function role's credentials
const ROTATION_HANDLER = `import { SecretsManagerClient, GetSecretValueCommand, PutSecretValueCommand, DescribeSecretCommand, UpdateSecretVersionStageCommand } from '@aws-sdk/client-secrets-manager';
const client = new SecretsManagerClient({});
export const handler = async ({ SecretId, ClientRequestToken: token, Step }) => {
  if (Step === 'createSecret') {
    const current = await client.send(new GetSecretValueCommand({ SecretId, VersionStage: 'AWSCURRENT' }));
    const value = JSON.parse(current.SecretString);
    value.password = 'rotated-' + token.slice(0, 8);
    await client.send(new PutSecretValueCommand({ SecretId, ClientRequestToken: token, SecretString: JSON.stringify(value), VersionStages: ['AWSPENDING'] }));
  } else if (Step === 'finishSecret') {
    const described = await client.send(new DescribeSecretCommand({ SecretId }));
    const current = Object.keys(described.VersionIdsToStages).find((id) => described.VersionIdsToStages[id].includes('AWSCURRENT'));
    if (current !== token) {
      await client.send(new UpdateSecretVersionStageCommand({ SecretId, VersionStage: 'AWSCURRENT', MoveToVersionId: token, RemoveFromVersionId: current }));
    }
  }
};`;

const app = liveApp();
const config = loadConfig();
// Read lazily: the session files are missing when the emulator is down and the tests skip
const connection = new EmulatorConnection(config);
const createdSecrets: string[] = [];
const cleanUpSteps: Array<() => Promise<unknown>> = [];

function rawClientConfig() {
  const session = connection.getSession();
  return {
    endpoint: config.emulatorEndpoint,
    region: config.region,
    credentials: session.credentials,
    requestHandler: new NodeHttpHandler({ httpsAgent: session.httpsAgent }),
  };
}

function secretPath(name: string, suffix = ''): string {
  return `/api/secretsmanager/secrets/${encodeURIComponent(name)}${suffix}`;
}

function sendJson(method: string, path: string, body: unknown): Promise<Response> {
  return Promise.resolve(
    app.request(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

async function storeSecret(name: string, secretString: string, extra: object = {}) {
  const response = await sendJson('POST', '/api/secretsmanager/secrets', {
    name,
    secretString,
    ...extra,
  });
  if (response.status === 201) createdSecrets.push(name);
  return response;
}

async function getSecret(name: string): Promise<SecretDetail> {
  const response = await app.request(secretPath(name));
  return ((await response.json()) as { secret: SecretDetail }).secret;
}

async function getRotationSettings(name: string): Promise<RotationSettingsDto> {
  const response = await app.request(secretPath(name, '/rotation'));
  return ((await response.json()) as { rotation: RotationSettingsDto }).rotation;
}

async function getValue(name: string): Promise<Record<string, unknown>> {
  const response = await app.request(secretPath(name, '/value'));
  const { value } = (await response.json()) as { value: SecretValueDto };
  return JSON.parse(value.secretString ?? '{}') as Record<string, unknown>;
}

async function listSecrets(includePlannedDeletion = false): Promise<SecretSummary[]> {
  const query = includePlannedDeletion ? '?includePlannedDeletion=true' : '';
  const response = await app.request(`/api/secretsmanager/secrets${query}`);
  return ((await response.json()) as { secrets: SecretSummary[] }).secrets;
}

async function waitFor<T>(read: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
  let value = await read();
  for (let attempt = 0; attempt < POLL_ATTEMPTS && !done(value); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    value = await read();
  }
  return value;
}

function currentVersionId(secret: SecretDetail): string | undefined {
  return Object.entries(secret.versionStages).find(([, stages]) =>
    stages.includes('AWSCURRENT'),
  )?.[0];
}

afterAll(async () => {
  for (const name of createdSecrets) {
    const secret = await app.request(secretPath(name));
    if (secret.status === 200) {
      const { replicas } = ((await secret.json()) as { secret: SecretDetail }).secret;
      if (replicas.length > 0) {
        await sendJson('POST', secretPath(name, '/replicas/remove'), {
          regions: replicas.map((replica) => replica.region),
        });
      }
    }
    await app.request(secretPath(name, '?force=true'), { method: 'DELETE' });
  }
  for (const step of cleanUpSteps.reverse()) await step().catch(() => undefined);
});

/** A function that gives the secret a new password. Secrets Manager may not call it yet. */
async function createRotationFunction(
  lambda: LambdaClient,
): Promise<{ functionName: string; functionArn: string }> {
  const iam = new IAMClient(rawClientConfig());
  const logs = new CloudWatchLogsClient(rawClientConfig());
  const roleName = uniqueName(`${PREFIX}-role`);
  const functionName = uniqueName(`${PREFIX}-rotate`);
  await iam.send(
    new CreateRoleCommand({
      RoleName: roleName,
      AssumeRolePolicyDocument: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { Service: 'lambda.amazonaws.com' },
            Action: 'sts:AssumeRole',
          },
        ],
      }),
    }),
  );
  cleanUpSteps.push(() => iam.send(new DeleteRoleCommand({ RoleName: roleName })));
  await iam.send(
    new PutRolePolicyCommand({
      RoleName: roleName,
      PolicyName: 'secrets',
      PolicyDocument: JSON.stringify({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Action: ['secretsmanager:*', 'logs:*'], Resource: '*' }],
      }),
    }),
  );
  cleanUpSteps.push(() =>
    iam.send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: 'secrets' })),
  );
  const { FunctionArn: functionArn } = await lambda.send(
    new CreateFunctionCommand({
      FunctionName: functionName,
      Runtime: 'nodejs22.x',
      Role: `arn:aws:iam::${ACCOUNT}:role/${roleName}`,
      Handler: 'index.handler',
      Timeout: 10,
      Code: { ZipFile: zipSync({ 'index.mjs': strToU8(ROTATION_HANDLER) }) },
    }),
  );
  cleanUpSteps.push(() =>
    logs.send(new DeleteLogGroupCommand({ logGroupName: `/aws/lambda/${functionName}` })),
  );
  cleanUpSteps.push(() => lambda.send(new DeleteFunctionCommand({ FunctionName: functionName })));
  await waitFor(
    () => lambda.send(new GetFunctionConfigurationCommand({ FunctionName: functionName })),
    (configuration) => configuration.State === 'Active',
  );
  return { functionName, functionArn: functionArn ?? '' };
}

async function allowRotation(lambda: LambdaClient, functionName: string): Promise<void> {
  await lambda.send(
    new AddPermissionCommand({
      FunctionName: functionName,
      StatementId: 'secretsmanager',
      Action: 'lambda:InvokeFunction',
      Principal: 'secretsmanager.amazonaws.com',
    }),
  );
}

describeLive('Secrets Manager against the emulator', () => {
  describe('storing and reading secrets', () => {
    it('should store a key/value secret, list it and record when it was retrieved', async () => {
      // Arrange
      const name = `${uniqueName(PREFIX)}/app+db=.@_`;

      // Act
      const created = await storeSecret(name, '{"apiKey":"a1"}', {
        description: 'live test',
        tags: { team: 'lc' },
      });
      const valueResponse = await app.request(secretPath(name, '/value'));
      const secret = await getSecret(name);

      // Assert
      expect(created.status).toBe(201);
      expect(valueResponse.headers.get('Cache-Control')).toBe('no-store');
      const { value } = (await valueResponse.json()) as { value: SecretValueDto };
      expect(value).toMatchObject({
        secretString: '{"apiKey":"a1"}',
        versionStages: ['AWSCURRENT'],
      });
      expect(secret).toMatchObject({
        name,
        description: 'live test',
        kmsKeyId: null,
        tags: { team: 'lc' },
      });
      // Secrets Manager records the day only
      expect(secret.lastAccessedDate).toMatch(/T00:00:00\.000Z$/);
      expect((await listSecrets()).map((listed) => listed.name)).toContain(name);
    });

    it('should answer 409 for a name that already exists', async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      await storeSecret(name, 'first');

      // Act
      const duplicate = await storeSecret(name, 'second');

      // Assert
      expect(duplicate.status).toBe(409);
    });

    it('should keep the old value as AWSPREVIOUS after a new value', async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      await storeSecret(name, 'v1');
      const loaded = { versionId: currentVersionId(await getSecret(name)) };

      // Act
      const put = await sendJson('PUT', secretPath(name, '/value'), {
        secretString: 'v2',
        loaded,
      });
      const outdated = await sendJson('PUT', secretPath(name, '/value'), {
        secretString: 'v3',
        loaded,
      });
      const versionsResponse = await app.request(secretPath(name, '/versions'));

      // Assert
      expect(put.status).toBe(204);
      expect(outdated.status).toBe(409);
      const { versions } = (await versionsResponse.json()) as { versions: SecretVersionDto[] };
      expect(versions.map((version) => version.stages).sort()).toEqual([
        ['AWSCURRENT'],
        ['AWSPREVIOUS'],
      ]);
    });

    it('should update the description and tags, keeping reserved tags out of the diff', async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      await storeSecret(name, 'x', { tags: { old: '1', same: 's' } });

      // Act
      const patch = await sendJson('PATCH', secretPath(name), { description: 'changed' });
      const tags = await sendJson('PUT', secretPath(name, '/tags'), {
        tags: { same: 's', added: '2' },
      });
      const secret = await getSecret(name);

      // Assert
      expect(patch.status).toBe(204);
      expect(tags.status).toBe(204);
      expect(secret.description).toBe('changed');
      expect(secret.tags).toEqual({ same: 's', added: '2' });
    });

    it('should list aws/secretsmanager first among the encryption keys', async () => {
      // Act
      const response = await app.request('/api/secretsmanager/encryption-keys');

      // Assert
      const { keys } = (await response.json()) as { keys: EncryptionKeyDto[] };
      expect(keys[0]).toMatchObject({ keyId: null, alias: 'aws/secretsmanager', isDefault: true });
    });
  });

  describe('resource policy', () => {
    it('should validate, attach, read and delete a policy', async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      await storeSecret(name, 'x');
      const policy = JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { AWS: `arn:aws:iam::${ACCOUNT}:root` },
            Action: 'secretsmanager:GetSecretValue',
            Resource: '*',
          },
        ],
      });
      const publicPolicy = policy.replace(`{"AWS":"arn:aws:iam::${ACCOUNT}:root"}`, '"*"');

      // Act
      const syntax = await sendJson('POST', '/api/secretsmanager/policy/validate', {
        policy: '{"Version":"2012-10-17","Statement":[]}',
      });
      const publicCheck = await sendJson('POST', '/api/secretsmanager/policy/validate', {
        policy: publicPolicy,
        secretId: name,
      });
      const put = await sendJson('PUT', secretPath(name, '/policy'), { policy, loaded: null });
      const outdated = await sendJson('PUT', secretPath(name, '/policy'), { policy, loaded: null });
      const stored = await app.request(secretPath(name, '/policy'));
      const removed = await app.request(secretPath(name, '/policy'), { method: 'DELETE' });
      const afterDelete = await app.request(secretPath(name, '/policy'));

      // Assert
      expect(await syntax.json()).toMatchObject({
        validation: { valid: false, errors: [{ check: 'SyntaxCheck' }] },
      });
      expect(await publicCheck.json()).toMatchObject({
        validation: { valid: false, errors: [{ check: 'BlockPublicPolicyCheck' }] },
      });
      expect(put.status).toBe(204);
      expect(outdated.status).toBe(409);
      const storedPolicy = ((await stored.json()) as { policy: string }).policy;
      expect(JSON.parse(storedPolicy)).toEqual(JSON.parse(policy));
      expect(removed.status).toBe(204);
      expect(await afterDelete.json()).toEqual({ policy: null });
    });

    it('should refuse to attach a public policy', async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      await storeSecret(name, 'x');

      // Act
      const response = await sendJson('PUT', secretPath(name, '/policy'), {
        policy: JSON.stringify({
          Version: '2012-10-17',
          Statement: [
            { Effect: 'Allow', Principal: '*', Action: 'secretsmanager:*', Resource: '*' },
          ],
        }),
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('replication', () => {
    it('should record a replica as in sync and remove it again', async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      await storeSecret(name, 'x');

      // Act
      const added = await sendJson('POST', secretPath(name, '/replicas'), {
        regions: [{ region: 'eu-west-1' }],
      });
      const synced = await waitFor(
        () => getSecret(name),
        (secret) => secret.replicas[0]?.status === 'InSync',
      );
      const removed = await sendJson('POST', secretPath(name, '/replicas/remove'), {
        regions: ['eu-west-1'],
      });

      // Assert
      expect(added.status).toBe(204);
      expect(synced.replicas).toEqual([
        expect.objectContaining({ region: 'eu-west-1', status: 'InSync' }),
      ]);
      expect(removed.status).toBe(204);
      expect((await getSecret(name)).replicas).toEqual([]);
    });
  });

  describe('deletion', () => {
    it('should schedule deletion, hide the secret from the default list and restore it', async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      await storeSecret(name, 'x');

      // Act
      const scheduled = await app.request(secretPath(name, '?recoveryWindowInDays=7'), {
        method: 'DELETE',
      });
      const defaultList = await listSecrets();
      const fullList = await listSecrets(true);
      const value = await app.request(secretPath(name, '/value'));
      const restored = await app.request(secretPath(name, '/restore'), { method: 'POST' });

      // Assert
      expect(scheduled.status).toBe(200);
      const { deletion } = (await scheduled.json()) as { deletion: { deletionDate: string } };
      expect(new Date(deletion.deletionDate).getTime()).toBeGreaterThan(Date.now());
      expect(defaultList.map((secret) => secret.name)).not.toContain(name);
      expect(fullList.find((secret) => secret.name === name)?.deletedDate).not.toBeNull();
      expect(value.status).toBe(400);
      expect(restored.status).toBe(204);
      expect((await getSecret(name)).deletedDate).toBeNull();
    });

    it('should answer 404 for a missing secret', async () => {
      // Act
      const response = await app.request(secretPath(uniqueName(PREFIX)));

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('rotation with a Lambda function', () => {
    it('should rotate through the function and turn rotation off again', async () => {
      // Arrange
      const lambda = new LambdaClient(rawClientConfig());
      const { functionName, functionArn } = await createRotationFunction(lambda);
      const name = uniqueName(PREFIX);
      await storeSecret(name, '{"username":"app","password":"first"}');
      const before = await getSecret(name);
      const rotation = { lambdaArn: functionArn, rules: { automaticallyAfterDays: 30 } };

      // Act
      const refused = await sendJson('PUT', secretPath(name, '/rotation'), rotation);
      await allowRotation(lambda, functionName);
      const configured = await sendJson('PUT', secretPath(name, '/rotation'), rotation);
      const rotated = await waitFor(
        () => getSecret(name),
        (secret) => currentVersionId(secret) !== currentVersionId(before),
      );
      const value = await app.request(secretPath(name, '/value'));
      const loaded = rotated.rotation;
      const newWindow = await sendJson('PUT', secretPath(name, '/rotation'), {
        rules: { automaticallyAfterDays: 30, duration: '2h' },
        rotateImmediately: false,
        loaded,
      });
      const windowed = await getSecret(name);
      const outdated = await sendJson('PUT', secretPath(name, '/rotation'), {
        rules: { automaticallyAfterDays: 60 },
        rotateImmediately: false,
        loaded,
      });
      // As the time unit "Weeks" of the form writes it
      const weekly = { scheduleExpression: 'cron(0 18 ? * MON,SAT *)', duration: '6h' };
      const weeklySaved = await sendJson('PUT', secretPath(name, '/rotation'), {
        rules: weekly,
        rotateImmediately: false,
        loaded: windowed.rotation,
      });
      const onWeekdays = await getSecret(name);
      const pastMidnight = await sendJson('PUT', secretPath(name, '/rotation'), {
        rules: { ...weekly, duration: '7h' },
        rotateImmediately: false,
      });
      const cancelled = await app.request(secretPath(name, '/rotation'), { method: 'DELETE' });

      // Assert
      expect(weeklySaved.status).toBe(204);
      expect(onWeekdays.rotation).toMatchObject(weekly);
      expect(pastMidnight.status).toBe(400);
      expect(newWindow.status).toBe(204);
      expect(windowed.rotation).toMatchObject({
        lambdaArn: functionArn,
        automaticallyAfterDays: 30,
        duration: '2h',
      });
      expect(outdated.status).toBe(409);
      expect(refused.status).toBe(400);
      expect(configured.status).toBe(204);
      expect(rotated.rotation).toMatchObject({
        enabled: true,
        lambdaArn: functionArn,
        automaticallyAfterDays: 30,
      });
      expect(rotated.rotation.lastRotatedDate).not.toBeNull();
      const { value: rotatedValue } = (await value.json()) as { value: SecretValueDto };
      expect(JSON.parse(rotatedValue.secretString ?? '{}').password).toMatch(/^rotated-/);
      expect(cancelled.status).toBe(204);
      expect((await getSecret(name)).rotation.enabled).toBe(false);
    });

    it('should keep the strategy in the value of a database secret', async () => {
      // Arrange
      const lambda = new LambdaClient(rawClientConfig());
      const { functionName, functionArn } = await createRotationFunction(lambda);
      const adminName = uniqueName(`${PREFIX}-admin`);
      const name = uniqueName(PREFIX);
      const database = { username: 'app', password: 'first', engine: 'mysql' };
      await storeSecret(adminName, '{"username":"admin","password":"admin"}');
      await storeSecret(name, JSON.stringify(database));
      const { arn: adminSecretArn } = await getSecret(adminName);
      const before = await getSecret(name);
      const opened = await getRotationSettings(name);
      const save = {
        lambdaArn: functionArn,
        rules: { scheduleExpression: 'rate(30 days)' },
        rotateImmediately: true,
        strategy: { adminSecretArn, loaded: { versionId: opened.strategy?.versionId } },
      };

      // Act: refused, as Secrets Manager may not call the function yet
      const refused = await sendJson('PUT', secretPath(name, '/rotation'), save);
      const afterRefusal = await getSecret(name);
      await allowRotation(lambda, functionName);
      const saved = await sendJson('PUT', secretPath(name, '/rotation'), save);
      const rotated = await waitFor(
        () => getValue(name),
        (value) => value.password !== database.password,
      );
      const outdated = await sendJson('PUT', secretPath(name, '/rotation'), {
        rotateImmediately: false,
        strategy: { ...save.strategy, adminSecretArn: null },
      });
      const { strategy } = await getRotationSettings(name);
      const single = await sendJson('PUT', secretPath(name, '/rotation'), {
        rotateImmediately: false,
        strategy: { adminSecretArn: null, loaded: { versionId: strategy?.versionId } },
      });

      // Assert
      expect(opened.strategy).toMatchObject({ adminSecretArn: null });
      expect(refused.status).toBe(400);
      expect(afterRefusal.versionStages).toEqual(before.versionStages);
      expect(saved.status).toBe(204);
      expect(rotated).toMatchObject({ engine: 'mysql', masterarn: adminSecretArn });
      expect(outdated.status).toBe(409);
      expect(strategy).toMatchObject({ adminSecretArn });
      expect(single.status).toBe(204);
      expect(await getValue(name)).toEqual({ ...database, password: rotated.password });
    });
  });

  describe('a secret that RDS manages', () => {
    it('should list the master user secret and refuse changes that belong to RDS', async () => {
      // Arrange
      const rds = new RDSClient(rawClientConfig());
      const instanceId = uniqueName(`${PREFIX}-db`);
      const created = await rds.send(
        new CreateDBInstanceCommand({
          DBInstanceIdentifier: instanceId,
          Engine: 'postgres',
          DBInstanceClass: 'db.t3.micro',
          AllocatedStorage: 20,
          MasterUsername: 'lcadmin',
          ManageMasterUserPassword: true,
        }),
      );
      cleanUpSteps.push(() =>
        rds.send(
          new DeleteDBInstanceCommand({
            DBInstanceIdentifier: instanceId,
            SkipFinalSnapshot: true,
            DeleteAutomatedBackups: true,
          }),
        ),
      );
      const secretArn = created.DBInstance?.MasterUserSecret?.SecretArn ?? '';

      // Act
      const listed = await listSecrets();
      const update = await sendJson('PATCH', secretPath(secretArn), { description: 'x' });
      const deletion = await app.request(secretPath(secretArn, '?recoveryWindowInDays=7'), {
        method: 'DELETE',
      });
      const databases = await app.request('/api/secretsmanager/databases?type=rds');

      // Assert
      const managed = listed.find((secret) => secret.arn === secretArn);
      expect(managed).toMatchObject({ owningService: 'rds' });
      expect(managed?.name).toMatch(/^rds!db-/);
      expect(update.status).toBe(400);
      expect(deletion.status).toBe(400);
      const { databases: rows } = (await databases.json()) as {
        databases: Array<{ identifier: string; host: string | null }>;
      };
      expect(rows.find((row) => row.identifier === instanceId)).toBeDefined();
    });
  });
});
