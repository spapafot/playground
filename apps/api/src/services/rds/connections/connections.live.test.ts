import net from 'node:net';
import {
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  ListRolePoliciesCommand,
} from '@aws-sdk/client-iam';
import { KMSClient, ScheduleKeyDeletionCommand } from '@aws-sdk/client-kms';
import {
  CreateDBClusterCommand,
  CreateDBInstanceCommand,
  DeleteDBClusterCommand,
  DeleteDBInstanceCommand,
  DeleteDBProxyCommand,
  DeleteIntegrationCommand,
  RDSClient,
  waitUntilDBInstanceAvailable,
} from '@aws-sdk/client-rds';
import {
  CreateSecretCommand,
  DeleteSecretCommand,
  SecretsManagerClient,
} from '@aws-sdk/client-secrets-manager';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { KmsKeyDto } from '../backups/exports-service.js';
import type { DbClusterDto, DbInstanceDto } from '../shared/rds-dtos.js';
import type { IntegrationDto } from './integrations-service.js';
import type { ProxyDto, ProxyTargetDto } from './proxies-service.js';
import type { ProxyEndpointDto } from './proxy-endpoints-service.js';
import type { StatementResultDto } from './query-editor-service.js';
import type { SecretDto } from './secrets-service.js';

const NAME_PREFIX = 'lc-rds-connections';
const PASSWORD = 'LcTest-Pass1';
const WAIT_SECONDS = 20;
const POLL_INTERVAL_MS = 300;
const POLL_ATTEMPTS = 40;
const SOCKET_TIMEOUT_MS = 5000;
const SUBNETS = ['subnet-00000000000000007', 'subnet-00000000000000009'];
// PostgreSQL's SSLRequest: length 8, then the request code 80877103
const POSTGRES_SSL_REQUEST = Buffer.from([0, 0, 0, 8, 0x04, 0xd2, 0x16, 0x2f]);
// ScheduleKeyDeletion's shortest window: keys cannot be deleted at once
const KEY_DELETION_DAYS = 7;
const REDSHIFT_TARGET =
  'arn:aws:redshift-serverless:us-east-1:000000000000:namespace/00000000-0000-0000-0000-000000000000';

const config = loadConfig();
const clients = new ClientFactory(config, new EmulatorConnection(config));
const rds = clients.provider('rds-connections-live', (baseConfig) => new RDSClient(baseConfig));
const secrets = clients.provider(
  'rds-connections-live-secrets',
  (baseConfig) => new SecretsManagerClient(baseConfig),
);
const kms = clients.provider('rds-connections-live-kms', (baseConfig) => new KMSClient(baseConfig));
const iam = clients.provider('rds-connections-live-iam', (baseConfig) => new IAMClient(baseConfig));
const app = liveApp();

const clusterId = uniqueName(`${NAME_PREFIX}-apg`);
const instanceId = uniqueName(`${NAME_PREFIX}-pg`);
const writerId = uniqueName(`${NAME_PREFIX}-apg-writer`);
const proxyName = uniqueName(`${NAME_PREFIX}-px`);
const renamedProxyName = `${proxyName}-b`;
const roleName = uniqueName(`${NAME_PREFIX}-role`);
const integrationName = uniqueName(`${NAME_PREFIX}-int`);
const encryptedIntegrationName = uniqueName(`${NAME_PREFIX}-enc`);
const secretArns: string[] = [];
const keyIds: string[] = [];

interface JsonResponse<Body> {
  status: number;
  body: Body;
}

async function call<Body>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<JsonResponse<Body>> {
  const response = await app.request(`/api/rds${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as Body };
}

async function poll<Value>(read: () => Promise<Value>, isDone: (value: Value) => boolean) {
  let value = await read();
  for (let attempt = 0; attempt < POLL_ATTEMPTS && !isDone(value); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    value = await read();
  }
  return value;
}

function firstByte(host: string, port: number, request: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    socket.setTimeout(SOCKET_TIMEOUT_MS, () => socket.destroy(new Error('socket timeout')));
    socket.once('connect', () => socket.write(request));
    socket.once('data', (data: Buffer) => {
      socket.destroy();
      resolve(data.toString('latin1', 0, 1));
    });
    socket.once('error', reject);
  });
}

function runSql(cluster: DbClusterDto, secretArn: string, sql: string) {
  return call<{ result?: StatementResultDto; error?: { code: string; message: string } }>(
    '/query-editor/statements',
    'POST',
    { clusterArn: cluster.arn, secretArn, sql },
  );
}

describeLive('RDS connections routes (live)', () => {
  let cluster: DbClusterDto;
  let instance: DbInstanceDto;

  beforeAll(async () => {
    await rds().send(
      new CreateDBClusterCommand({
        DBClusterIdentifier: clusterId,
        Engine: 'aurora-postgresql',
        MasterUsername: 'postgres',
        MasterUserPassword: PASSWORD,
        EnableHttpEndpoint: true,
        ServerlessV2ScalingConfiguration: { MinCapacity: 0.5, MaxCapacity: 2 },
      }),
    );
    // Since release 1.0.1111 the Data API runs statements only on a cluster with an instance
    await rds().send(
      new CreateDBInstanceCommand({
        DBInstanceIdentifier: writerId,
        DBClusterIdentifier: clusterId,
        Engine: 'aurora-postgresql',
        DBInstanceClass: 'db.serverless',
      }),
    );
    await rds().send(
      new CreateDBInstanceCommand({
        DBInstanceIdentifier: instanceId,
        Engine: 'postgres',
        DBInstanceClass: 'db.t3.micro',
        AllocatedStorage: 20,
        MasterUsername: 'postgres',
        MasterUserPassword: PASSWORD,
      }),
    );
    for (const id of [instanceId, writerId]) {
      await waitUntilDBInstanceAvailable(
        { client: rds(), maxWaitTime: WAIT_SECONDS, minDelay: 1 },
        { DBInstanceIdentifier: id },
      );
    }
    const instanceSecret = await secrets().send(
      new CreateSecretCommand({
        Name: uniqueName(`${NAME_PREFIX}-secret`),
        SecretString: JSON.stringify({ username: 'postgres', password: PASSWORD }),
      }),
    );
    secretArns.push(instanceSecret.ARN ?? '');
    cluster = (await call<{ cluster: DbClusterDto }>(`/db-clusters/${clusterId}`)).body.cluster;
    instance = (await call<{ instance: DbInstanceDto }>(`/db-instances/${instanceId}`)).body
      .instance;
  });

  afterAll(async () => {
    const ignore = () => undefined;
    for (const name of [proxyName, renamedProxyName]) {
      await rds()
        .send(new DeleteDBProxyCommand({ DBProxyName: name }))
        .catch(ignore);
    }
    for (const name of [integrationName, encryptedIntegrationName]) {
      await rds()
        .send(new DeleteIntegrationCommand({ IntegrationIdentifier: name }))
        .catch(ignore);
    }
    for (const keyId of keyIds) {
      await kms()
        .send(
          new ScheduleKeyDeletionCommand({ KeyId: keyId, PendingWindowInDays: KEY_DELETION_DAYS }),
        )
        .catch(ignore);
    }
    const policies = await iam()
      .send(new ListRolePoliciesCommand({ RoleName: roleName }))
      .catch(() => ({ PolicyNames: [] }));
    for (const policyName of policies.PolicyNames ?? []) {
      await iam()
        .send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }))
        .catch(ignore);
    }
    await iam()
      .send(new DeleteRoleCommand({ RoleName: roleName }))
      .catch(ignore);
    for (const secretArn of secretArns) {
      await secrets()
        .send(new DeleteSecretCommand({ SecretId: secretArn, ForceDeleteWithoutRecovery: true }))
        .catch(ignore);
    }
    for (const id of [instanceId, writerId]) {
      await rds()
        .send(
          new DeleteDBInstanceCommand({
            DBInstanceIdentifier: id,
            SkipFinalSnapshot: true,
            DeleteAutomatedBackups: true,
          }),
        )
        .catch(ignore);
    }
    await rds()
      .send(new DeleteDBClusterCommand({ DBClusterIdentifier: clusterId, SkipFinalSnapshot: true }))
      .catch(ignore);
  });

  it('should store query editor credentials and run statements one at a time', async () => {
    // Arrange
    const created = await call<{ secret: SecretDto }>('/query-editor/credentials', 'POST', {
      clusterId,
      username: 'postgres',
      password: PASSWORD,
    });
    expect(created.status).toBe(201);
    secretArns.push(created.body.secret.arn);
    expect(created.body.secret.name).toMatch(
      new RegExp(`^rds-db-credentials/${cluster.resourceId}/postgres/\\d+$`),
    );
    const secretArn = created.body.secret.arn;

    // Act
    const one = await runSql(cluster, secretArn, 'select 1 as one;');
    const table = await runSql(
      cluster,
      secretArn,
      'create table lc_conn_items (id int, name text)',
    );
    const insert = await runSql(cluster, secretArn, "insert into lc_conn_items values (1, 'a')");
    const select = await runSql(cluster, secretArn, 'select * from lc_conn_items');
    await runSql(cluster, secretArn, 'drop table lc_conn_items');
    const twoAtOnce = await runSql(cluster, secretArn, 'select 1; select 2');

    // Assert
    expect(one.body.result).toMatchObject({ columns: [{ name: 'one' }], records: [[1]] });
    expect(table.body.result?.records).toBeNull();
    expect(insert.body.result?.numberOfRecordsUpdated).toBe(1);
    expect(select.body.result?.records).toEqual([[1, 'a']]);
    expect(twoAtOnce.status).toBe(400);
    expect(twoAtOnce.body.error?.message).toBe("Multistatements aren't supported.");
  });

  it('should create a proxy whose new role lets the target become available', async () => {
    // Act
    const created = await call<{ proxy: ProxyDto }>('/proxies', 'POST', {
      name: proxyName,
      engineFamily: 'POSTGRESQL',
      idleClientTimeout: 1800,
      requireTls: true,
      debugLogging: false,
      role: { mode: 'new', roleName },
      secretArns: [secretArns[0]],
      clientPasswordAuthType: 'POSTGRES_SCRAM_SHA_256',
      iamAuth: 'DISABLED',
      subnetIds: SUBNETS,
      securityGroupIds: [],
      target: { kind: 'instance', id: instanceId },
      connectionPool: { maxConnectionsPercent: 90 },
      tags: [{ key: 'area', value: 'connections' }],
    });

    // Assert
    expect(created.status).toBe(201);
    const targets = await poll(
      async () =>
        (await call<{ targets: ProxyTargetDto[] }>(`/proxies/${proxyName}/targets`)).body.targets,
      (list) => list.length > 0 && list.every((target) => target.state === 'AVAILABLE'),
    );
    expect(targets).toEqual([
      expect.objectContaining({ rdsResourceId: instanceId, state: 'AVAILABLE' }),
    ]);
    const proxy = (await call<{ proxy: ProxyDto }>(`/proxies/${proxyName}`)).body.proxy;
    expect(proxy.endpoint?.address).toBe('127.0.0.1');
    const answer = await firstByte('127.0.0.1', proxy.endpoint?.port ?? 0, POSTGRES_SSL_REQUEST);
    expect(answer).toBe('S');
    const groups = await call<{ targetGroups: { maxConnectionsPercent: number }[] }>(
      `/proxies/${proxyName}/target-groups`,
    );
    expect(groups.body.targetGroups[0]?.maxConnectionsPercent).toBe(90);
  });

  it('should create, rename and delete an endpoint of the proxy', async () => {
    // Arrange
    const endpointsPath = `/proxies/${proxyName}/endpoints`;
    const endpointName = `${proxyName}-ep`;
    const readEndpoint = (name: string) =>
      call<{ endpoint: ProxyEndpointDto }>(`${endpointsPath}/${name}`);

    // Act
    const created = await call(endpointsPath, 'POST', {
      name: endpointName,
      targetRole: 'READ_WRITE',
      subnetIds: SUBNETS,
      securityGroupIds: [],
    });
    const available = await poll(
      async () => (await readEndpoint(endpointName)).body.endpoint,
      (endpoint) => endpoint.status === 'available',
    );
    const answer = await firstByte(
      '127.0.0.1',
      available.endpoint?.port ?? 0,
      POSTGRES_SSL_REQUEST,
    );
    const renamed = await call(`${endpointsPath}/${endpointName}`, 'PATCH', {
      newName: `${endpointName}-b`,
    });
    const listed = await call<{ endpoints: ProxyEndpointDto[] }>(endpointsPath);
    const defaultEndpoint = listed.body.endpoints.find(({ isDefault }) => isDefault);
    const refused = await call(`${endpointsPath}/${defaultEndpoint?.name}`, 'DELETE');
    await poll(
      async () => (await readEndpoint(`${endpointName}-b`)).body.endpoint,
      (endpoint) => endpoint.status === 'available',
    );
    const deleted = await call(`${endpointsPath}/${endpointName}-b`, 'DELETE');
    const gone = await poll(
      () => readEndpoint(`${endpointName}-b`),
      (response) => response.status === 404,
    );

    // Assert
    expect(created.status).toBe(201);
    expect(answer).toBe('S');
    expect(renamed.status).toBe(200);
    expect(listed.body.endpoints.map(({ name }) => name).sort()).toEqual([
      proxyName,
      `${endpointName}-b`,
    ]);
    expect(refused.status).toBe(409);
    expect(deleted.status).toBe(204);
    expect(gone.status).toBe(404);
  });

  it('should modify, rename and delete the proxy', async () => {
    // The second secret was added after the form was opened with the first one
    await call(`/proxies/${proxyName}`, 'PATCH', { auth: { secretArns } });
    const refused = await call(`/proxies/${proxyName}`, 'PATCH', {
      connectionPool: { maxIdleConnectionsPercent: 20 },
      loaded: { poolShares: { maxConnectionsPercent: 100, maxIdleConnectionsPercent: 50 } },
    });
    const modified = await call<{ proxy: ProxyDto }>(`/proxies/${proxyName}`, 'PATCH', {
      newName: renamedProxyName,
      idleClientTimeout: 900,
      debugLogging: true,
      auth: { iamAuth: 'REQUIRED' },
      connectionPool: { maxConnectionsPercent: 60 },
      loaded: { secretArns: [secretArns[0]], securityGroupIds: [] },
    });
    const { proxy } = (await call<{ proxy: ProxyDto }>(`/proxies/${renamedProxyName}`)).body;
    const pools = await call<{ targetGroups: { maxConnectionsPercent: number }[] }>(
      `/proxies/${renamedProxyName}/target-groups`,
    );
    const deleted = await call(`/proxies/${renamedProxyName}`, 'DELETE');
    // The proxy is listed as deleting for a moment
    const gone = await poll(
      () => call(`/proxies/${renamedProxyName}`),
      (response) => response.status === 404,
    );

    // The pool has 90 percent since the create
    expect(refused.status).toBe(409);
    expect(pools.body.targetGroups[0]?.maxConnectionsPercent).toBe(60);
    expect(proxy.auth.map((entry) => [entry.secretArn, entry.iamAuth])).toEqual(
      secretArns.map((secretArn) => [secretArn, 'REQUIRED']),
    );
    expect(modified.body.proxy).toMatchObject({
      name: renamedProxyName,
      idleClientTimeout: 900,
      debugLogging: true,
    });
    expect(deleted.status).toBe(204);
    expect(gone.status).toBe(404);
  });

  it('should answer the DB load of an instance from Performance Insights', async () => {
    const endTime = new Date();
    const startTime = new Date(endTime.getTime() - 5 * 60 * 1000);
    const query = new URLSearchParams({
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
      periodSeconds: '60',
    });

    const load = await call<{ series: { points: unknown[] }[] }>(
      `/insights/${instance.resourceId}/db-load?${query.toString()}`,
    );
    const top = await call<{ keys: unknown[] }>(
      `/insights/${instance.resourceId}/top?${query.toString().replace('periodSeconds=60', 'group=db.wait_event')}`,
    );

    expect(load.status).toBe(200);
    expect(load.body.series[0]?.points.length).toBeGreaterThan(0);
    expect(top.status).toBe(200);
  });

  it('should encrypt an integration with a chosen key and keep both when it is modified', async () => {
    // Arrange
    const name = encryptedIntegrationName;
    const path = `/integrations/${name}`;
    const { body: made } = await call<{ key: KmsKeyDto }>('/export/kms-keys', 'POST', {});
    keyIds.push(made.key.id);
    const body = { name, sourceArn: cluster.arn, targetArn: REDSHIFT_TARGET, tags: [] };
    const encryptionContext = { Department: 'Analytics' };
    const untilActive = () =>
      poll(
        async () => (await call<{ integration: IntegrationDto }>(path)).body.integration,
        (integration) => integration.status === 'active',
      );

    // Act
    const refused = await call('/integrations', 'POST', { ...body, kmsKeyId: `${made.key.arn}0` });
    const created = await call('/integrations', 'POST', {
      ...body,
      kmsKeyId: made.key.arn,
      encryptionContext,
    });
    await untilActive();
    await call(path, 'PATCH', { description: 'Orders' });
    const modified = await untilActive();

    // Assert
    expect(refused.status).toBe(400);
    expect(created.status).toBe(201);
    expect(modified).toMatchObject({
      description: 'Orders',
      kmsKeyId: made.key.arn,
      encryptionContext,
    });
  });

  it('should create, modify and delete a zero-ETL integration', async () => {
    const created = await call<{ integration: IntegrationDto }>('/integrations', 'POST', {
      name: integrationName,
      sourceArn: cluster.arn,
      targetArn: REDSHIFT_TARGET,
      tags: [],
    });
    const active = await poll(
      async () =>
        (await call<{ integration: IntegrationDto }>(`/integrations/${integrationName}`)).body
          .integration,
      (integration) => integration.status === 'active',
    );
    const modified = await call<{ integration: IntegrationDto }>(
      `/integrations/${integrationName}`,
      'PATCH',
      { description: 'Orders to Redshift', dataFilter: 'include: postgres.*.*' },
    );
    // A modifying integration refuses DeleteIntegration (InvalidIntegrationStateFault)
    await poll(
      async () =>
        (await call<{ integration: IntegrationDto }>(`/integrations/${integrationName}`)).body
          .integration,
      (integration) => integration.status === 'active',
    );
    const refused = await call(`/integrations/${integrationName}`, 'PATCH', {
      dataFilter: 'include: mine.*.*',
      loaded: { dataFilter: null },
    });
    const deleted = await call(`/integrations/${integrationName}`, 'DELETE');

    expect(created.status).toBe(201);
    expect(active.status).toBe('active');
    expect(modified.body.integration).toMatchObject({
      description: 'Orders to Redshift',
      dataFilter: 'include: postgres.*.*',
    });
    expect(refused.status).toBe(409);
    expect(deleted.status).toBe(204);
  });
});
