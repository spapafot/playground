import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  ListRolesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import {
  DescribeDimensionKeysCommand,
  GetResourceMetricsCommand,
  PIClient,
} from '@aws-sdk/client-pi';
import {
  CreateDBProxyCommand,
  CreateDBProxyEndpointCommand,
  type DBProxy,
  type DBProxyEndpoint,
  CreateIntegrationCommand,
  DeleteDBProxyCommand,
  DeleteDBProxyEndpointCommand,
  DeleteIntegrationCommand,
  DescribeDBClustersCommand,
  DescribeDBProxiesCommand,
  DescribeDBProxyEndpointsCommand,
  DescribeDBProxyTargetGroupsCommand,
  DescribeDBProxyTargetsCommand,
  DescribeIntegrationsCommand,
  type Integration,
  ModifyDBProxyCommand,
  ModifyDBProxyEndpointCommand,
  ModifyDBProxyTargetGroupCommand,
  ModifyIntegrationCommand,
  RDSClient,
  RegisterDBProxyTargetsCommand,
} from '@aws-sdk/client-rds';
import { ExecuteStatementCommand, RDSDataClient } from '@aws-sdk/client-rds-data';
import {
  CreateSecretCommand,
  DescribeSecretCommand,
  ListSecretsCommand,
  SecretsManagerClient,
} from '@aws-sdk/client-secrets-manager';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestRdsContext, rdsFault, withApiErrors } from '../rds-test-context.js';
import { createConnectionsRoutes } from './routes.js';

const rdsMock = mockClient(RDSClient);
const dataMock = mockClient(RDSDataClient);
const secretsMock = mockClient(SecretsManagerClient);
const iamMock = mockClient(IAMClient);
const piMock = mockClient(PIClient);

const ACCOUNT = '000000000000';
const CLUSTER_ARN = `arn:aws:rds:us-east-1:${ACCOUNT}:cluster:lc-rds-apg`;
const SECRET_ARN = `arn:aws:secretsmanager:us-east-1:${ACCOUNT}:secret:lc-rds-secret-AbCdEf`;
const ROLE_ARN = `arn:aws:iam::${ACCOUNT}:role/lc-rds-proxy-role`;
const INTEGRATION_ARN = `arn:aws:rds:us-east-1:${ACCOUNT}:integration:0f1e2d3c`;
const TARGET_ARN = `arn:aws:redshift-serverless:us-east-1:${ACCOUNT}:namespace/0000-1111`;
const SUBNETS = ['subnet-00000000000000007', 'subnet-00000000000000009'];
const RESOURCE_ID = 'db-ABCDEFGHIJKLMNOP';
const WINDOW = 'startTime=2026-11-21T08:00:00Z&endTime=2026-11-21T11:00:00Z';

function routes() {
  return withApiErrors(createConnectionsRoutes(createTestRdsContext()));
}

const PROXY: DBProxy = {
  DBProxyName: 'lc-rds-proxy',
  DBProxyArn: `arn:aws:rds:us-east-1:${ACCOUNT}:db-proxy:lc-rds-proxy`,
  Status: 'creating',
  EngineFamily: 'POSTGRESQL',
  VpcId: 'vpc-00000000000000001',
  VpcSubnetIds: SUBNETS,
  Auth: [{ AuthScheme: 'SECRETS', SecretArn: SECRET_ARN, IAMAuth: 'DISABLED' }],
  RoleArn: ROLE_ARN,
  Endpoint: '0.0.0.0:9318',
  RequireTLS: true,
  IdleClientTimeout: 1800,
  DebugLogging: false,
};

function createProxyBody(overrides: Record<string, unknown> = {}) {
  return {
    name: 'lc-rds-proxy',
    engineFamily: 'POSTGRESQL',
    idleClientTimeout: 1800,
    requireTls: true,
    debugLogging: false,
    role: { mode: 'new', roleName: 'lc-rds-proxy-role' },
    secretArns: [SECRET_ARN],
    clientPasswordAuthType: 'POSTGRES_SCRAM_SHA_256',
    iamAuth: 'DISABLED',
    subnetIds: SUBNETS,
    securityGroupIds: [],
    target: { kind: 'instance', id: 'lc-rds-pg' },
    connectionPool: {},
    tags: [],
    ...overrides,
  };
}

describe('RDS connections routes', () => {
  beforeEach(() => {
    rdsMock.reset();
    dataMock.reset();
    secretsMock.reset();
    iamMock.reset();
    piMock.reset();
  });

  describe('query editor', () => {
    it('should run one statement and flatten the Data API values', async () => {
      // Arrange
      dataMock.on(ExecuteStatementCommand).resolves({
        columnMetadata: [
          { name: 'id', label: 'id', typeName: 'int4' },
          { name: 'name', label: 'name', typeName: 'text' },
          { name: 'ok', label: 'ok', typeName: 'bool' },
        ],
        records: [
          [{ longValue: 1 }, { stringValue: 'a' }, { booleanValue: true }],
          [{ longValue: 2 }, { isNull: true }, { booleanValue: false }],
        ],
        numberOfRecordsUpdated: 0,
      });

      // Act
      const response = await callRoute(routes(), '/query-editor/statements', 'POST', {
        clusterArn: CLUSTER_ARN,
        secretArn: SECRET_ARN,
        database: 'appdb',
        sql: 'select * from items',
      });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body?.result).toMatchObject({
        columns: [
          { name: 'id', typeName: 'int4' },
          { name: 'name', typeName: 'text' },
          { name: 'ok', typeName: 'bool' },
        ],
        records: [
          [1, 'a', true],
          [2, null, false],
        ],
        numberOfRecordsUpdated: 0,
      });
      expect(dataMock.commandCalls(ExecuteStatementCommand)[0]?.args[0].input).toMatchObject({
        resourceArn: CLUSTER_ARN,
        secretArn: SECRET_ARN,
        database: 'appdb',
        includeResultMetadata: true,
      });
    });

    it('should answer null records for a statement without a result set', async () => {
      dataMock.on(ExecuteStatementCommand).resolves({ numberOfRecordsUpdated: 3 });

      const response = await callRoute(routes(), '/query-editor/statements', 'POST', {
        clusterArn: CLUSTER_ARN,
        secretArn: SECRET_ARN,
        sql: "update items set name = 'b'",
      });

      expect(response.body?.result).toMatchObject({ records: null, numberOfRecordsUpdated: 3 });
    });

    it('should pass the database error through as a 400', async () => {
      dataMock
        .on(ExecuteStatementCommand)
        .rejects(rdsFault('DatabaseErrorException', 400, 'ERROR: syntax error at or near "selec"'));

      const response = await callRoute(routes(), '/query-editor/statements', 'POST', {
        clusterArn: CLUSTER_ARN,
        secretArn: SECRET_ARN,
        sql: 'selec 1',
      });

      expect(response.status).toBe(400);
      expect(response.body?.error).toEqual({
        code: 'DatabaseErrorException',
        message: 'ERROR: syntax error at or near "selec"',
      });
    });

    it('should refuse an empty statement', async () => {
      const response = await callRoute(routes(), '/query-editor/statements', 'POST', {
        clusterArn: CLUSTER_ARN,
        secretArn: SECRET_ARN,
        sql: '   ',
      });

      expect(response.status).toBe(400);
      expect(dataMock.commandCalls(ExecuteStatementCommand)).toHaveLength(0);
    });

    it('should store new credentials under the console name for the cluster', async () => {
      // Arrange
      rdsMock.on(DescribeDBClustersCommand).resolves({
        DBClusters: [
          {
            DBClusterIdentifier: 'lc-rds-apg',
            DbClusterResourceId: 'cluster-ABC',
            Engine: 'aurora-postgresql',
          },
        ],
      });
      secretsMock.on(CreateSecretCommand).resolves({ ARN: SECRET_ARN, Name: 'created' });
      secretsMock.on(DescribeSecretCommand).resolves({ ARN: SECRET_ARN, Name: 'created' });

      // Act
      const response = await callRoute(routes(), '/query-editor/credentials', 'POST', {
        clusterId: 'lc-rds-apg',
        username: 'postgres',
        password: 'secret-pass',
      });

      // Assert
      expect(response.status).toBe(201);
      const input = secretsMock.commandCalls(CreateSecretCommand)[0]?.args[0].input;
      expect(input?.Name).toMatch(/^rds-db-credentials\/cluster-ABC\/postgres\/\d+$/);
      expect(JSON.parse(input?.SecretString ?? '{}')).toEqual({
        dbClusterIdentifier: 'lc-rds-apg',
        engine: 'aurora-postgresql',
        username: 'postgres',
        password: 'secret-pass',
      });
    });

    it('should list secrets with the RDS-managed primary resource', async () => {
      secretsMock.on(ListSecretsCommand).resolves({
        SecretList: [
          {
            ARN: SECRET_ARN,
            Name: 'rds!cluster-1',
            OwningService: 'rds',
            Tags: [{ Key: 'aws:rds:primaryDBClusterArn', Value: CLUSTER_ARN }],
          },
        ],
      });

      const response = await callRoute(routes(), '/query-editor/secrets');

      expect(response.body?.secrets).toEqual([
        expect.objectContaining({
          arn: SECRET_ARN,
          owningService: 'rds',
          primaryResourceArn: CLUSTER_ARN,
        }),
      ]);
    });
  });

  describe('proxies', () => {
    it('should list proxies with a dialable endpoint', async () => {
      rdsMock.on(DescribeDBProxiesCommand).resolves({ DBProxies: [PROXY] });

      const response = await callRoute(routes(), '/proxies');

      expect(response.status).toBe(200);
      expect(response.body?.proxies).toEqual([
        expect.objectContaining({
          name: 'lc-rds-proxy',
          engineFamily: 'POSTGRESQL',
          endpoint: { address: '127.0.0.1', port: 9318 },
          requireTls: true,
          auth: [expect.objectContaining({ secretArn: SECRET_ARN, iamAuth: 'DISABLED' })],
        }),
      ]);
    });

    it('should answer 404 for a missing proxy', async () => {
      rdsMock
        .on(DescribeDBProxiesCommand)
        .rejects(rdsFault('DBProxyNotFoundFault', 404, "DBProxy 'lc-nope' not found."));

      const response = await callRoute(routes(), '/proxies/lc-nope');

      expect(response.status).toBe(404);
    });

    it('should create a role for the secrets, the proxy, then register the target', async () => {
      // Arrange
      iamMock.on(CreateRoleCommand).resolves({
        Role: {
          RoleName: 'lc-rds-proxy-role',
          Arn: ROLE_ARN,
          Path: '/',
          RoleId: 'id',
          CreateDate: new Date(),
        },
      });
      iamMock.on(PutRolePolicyCommand).resolves({});
      rdsMock.on(CreateDBProxyCommand).resolves({ DBProxy: PROXY });
      rdsMock.on(RegisterDBProxyTargetsCommand).resolves({ DBProxyTargets: [] });

      // Act
      const response = await callRoute(routes(), '/proxies', 'POST', createProxyBody());

      // Assert
      expect(response.status).toBe(201);
      const trust =
        iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input.AssumeRolePolicyDocument;
      expect(JSON.parse(trust ?? '{}').Statement[0].Principal).toEqual({
        Service: 'rds.amazonaws.com',
      });
      const policy = JSON.parse(
        iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input.PolicyDocument ?? '{}',
      );
      expect(policy.Statement[0]).toMatchObject({
        Action: ['secretsmanager:GetSecretValue'],
        Resource: [SECRET_ARN],
      });
      expect(rdsMock.commandCalls(CreateDBProxyCommand)[0]?.args[0].input).toMatchObject({
        DBProxyName: 'lc-rds-proxy',
        EngineFamily: 'POSTGRESQL',
        RoleArn: ROLE_ARN,
        RequireTLS: true,
        Auth: [
          {
            AuthScheme: 'SECRETS',
            SecretArn: SECRET_ARN,
            IAMAuth: 'DISABLED',
            ClientPasswordAuthType: 'POSTGRES_SCRAM_SHA_256',
          },
        ],
      });
      expect(rdsMock.commandCalls(ModifyDBProxyTargetGroupCommand)).toHaveLength(0);
      expect(rdsMock.commandCalls(RegisterDBProxyTargetsCommand)[0]?.args[0].input).toEqual({
        DBProxyName: 'lc-rds-proxy',
        TargetGroupName: 'default',
        DBInstanceIdentifiers: ['lc-rds-pg'],
        DBClusterIdentifiers: undefined,
      });
    });

    it('should use an existing role and set the pool before registering a cluster', async () => {
      rdsMock.on(CreateDBProxyCommand).resolves({ DBProxy: PROXY });
      rdsMock
        .on(ModifyDBProxyTargetGroupCommand)
        .resolves({ DBProxyTargetGroup: { TargetGroupName: 'default' } });
      rdsMock.on(RegisterDBProxyTargetsCommand).resolves({});

      await callRoute(
        routes(),
        '/proxies',
        'POST',
        createProxyBody({
          role: { mode: 'existing', roleArn: ROLE_ARN },
          target: { kind: 'cluster', id: 'lc-rds-apg' },
          connectionPool: { maxConnectionsPercent: 80, maxIdleConnectionsPercent: 40 },
        }),
      );

      expect(iamMock.commandCalls(CreateRoleCommand)).toHaveLength(0);
      expect(rdsMock.commandCalls(ModifyDBProxyTargetGroupCommand)[0]?.args[0].input).toMatchObject(
        {
          TargetGroupName: 'default',
          ConnectionPoolConfig: { MaxConnectionsPercent: 80, MaxIdleConnectionsPercent: 40 },
        },
      );
      expect(rdsMock.commandCalls(RegisterDBProxyTargetsCommand)[0]?.args[0].input).toMatchObject({
        DBClusterIdentifiers: ['lc-rds-apg'],
      });
    });

    it('should refuse one subnet and idle connections above the maximum', async () => {
      const oneSubnet = await callRoute(
        routes(),
        '/proxies',
        'POST',
        createProxyBody({ subnetIds: [SUBNETS[0]] }),
      );
      const idleAboveMax = await callRoute(
        routes(),
        '/proxies',
        'POST',
        createProxyBody({
          connectionPool: { maxConnectionsPercent: 10, maxIdleConnectionsPercent: 40 },
        }),
      );

      expect(oneSubnet.status).toBe(400);
      expect(idleAboveMax.status).toBe(400);
      expect(rdsMock.commandCalls(CreateDBProxyCommand)).toHaveLength(0);
    });

    it('should map target health with the endpoint the emulator publishes', async () => {
      rdsMock.on(DescribeDBProxyTargetsCommand).resolves({
        Targets: [
          {
            TargetArn: `arn:aws:rds:us-east-1:${ACCOUNT}:db:lc-rds-pg`,
            RdsResourceId: 'lc-rds-pg',
            Endpoint: '0.0.0.0',
            Port: 9304,
            Type: 'RDS_INSTANCE',
            Role: 'READ_WRITE',
            TargetHealth: {
              State: 'UNAVAILABLE',
              Reason: 'AUTH_FAILURE',
              Description: 'Not authorized.',
            },
          },
        ],
      });

      const response = await callRoute(routes(), '/proxies/lc-rds-proxy/targets');

      expect(response.body?.targets).toEqual([
        expect.objectContaining({
          rdsResourceId: 'lc-rds-pg',
          endpoint: { address: '127.0.0.1', port: 9304 },
          state: 'UNAVAILABLE',
          reason: 'AUTH_FAILURE',
        }),
      ]);
    });

    it('should send only the changed proxy settings and the pool', async () => {
      rdsMock.on(DescribeDBProxiesCommand).resolves({ DBProxies: [PROXY] });
      rdsMock.on(DescribeDBProxyTargetGroupsCommand).resolves({
        TargetGroups: [
          {
            TargetGroupName: 'default',
            IsDefault: true,
            ConnectionPoolConfig: { MaxConnectionsPercent: 100, MaxIdleConnectionsPercent: 40 },
          },
        ],
      });
      rdsMock
        .on(ModifyDBProxyCommand)
        .resolves({ DBProxy: { ...PROXY, DBProxyName: 'lc-rds-renamed' } });
      rdsMock.on(ModifyDBProxyTargetGroupCommand).resolves({});

      const response = await callRoute(routes(), '/proxies/lc-rds-proxy', 'PATCH', {
        newName: 'lc-rds-renamed',
        requireTls: false,
        connectionPool: { maxConnectionsPercent: 50 },
      });

      expect(response.status).toBe(200);
      expect(rdsMock.commandCalls(ModifyDBProxyCommand)[0]?.args[0].input).toEqual({
        DBProxyName: 'lc-rds-proxy',
        NewDBProxyName: 'lc-rds-renamed',
        RequireTLS: false,
        IdleClientTimeout: undefined,
        DebugLogging: undefined,
        RoleArn: undefined,
        SecurityGroups: undefined,
        Auth: undefined,
      });
      // The emulator checks the idle connections against the maximum that it is sent
      expect(rdsMock.commandCalls(ModifyDBProxyTargetGroupCommand)[0]?.args[0].input).toMatchObject(
        {
          DBProxyName: 'lc-rds-proxy',
          TargetGroupName: 'default',
          ConnectionPoolConfig: { MaxConnectionsPercent: 50, MaxIdleConnectionsPercent: 40 },
        },
      );
    });

    it('should refuse new maximum connections when somebody changed the idle ones', async () => {
      rdsMock.on(DescribeDBProxiesCommand).resolves({ DBProxies: [PROXY] });
      rdsMock.on(DescribeDBProxyTargetGroupsCommand).resolves({
        TargetGroups: [
          {
            TargetGroupName: 'default',
            IsDefault: true,
            ConnectionPoolConfig: { MaxConnectionsPercent: 100, MaxIdleConnectionsPercent: 10 },
          },
        ],
      });

      const response = await callRoute(routes(), '/proxies/lc-rds-proxy', 'PATCH', {
        requireTls: false,
        connectionPool: { maxConnectionsPercent: 80 },
        loaded: { poolShares: { maxConnectionsPercent: 100, maxIdleConnectionsPercent: 50 } },
      });

      expect(response.status).toBe(409);
      expect(rdsMock.commandCalls(ModifyDBProxyTargetGroupCommand)).toHaveLength(0);
      expect(rdsMock.commandCalls(ModifyDBProxyCommand)).toHaveLength(0);
    });

    it('should keep the secrets, groups and descriptions that the form does not know', async () => {
      const otherArn = `${SECRET_ARN}-other`;
      const newArn = `${SECRET_ARN}-new`;
      const elsewhere = {
        AuthScheme: 'SECRETS' as const,
        SecretArn: otherArn,
        Description: 'Added elsewhere',
        IAMAuth: 'REQUIRED' as const,
      };
      const opened = { ...PROXY.Auth?.[0], Description: 'The first one' };
      rdsMock.on(DescribeDBProxiesCommand).resolves({
        DBProxies: [
          {
            ...PROXY,
            Auth: [opened, elsewhere],
            VpcSecurityGroupIds: ['sg-a', 'sg-elsewhere'],
          },
        ],
      });
      rdsMock.on(ModifyDBProxyCommand).resolves({ DBProxy: PROXY });

      await callRoute(routes(), '/proxies/lc-rds-proxy', 'PATCH', {
        auth: { secretArns: [SECRET_ARN, newArn] },
        securityGroupIds: ['sg-a', 'sg-b'],
        loaded: { secretArns: [SECRET_ARN], securityGroupIds: ['sg-a'] },
      });

      const input = rdsMock.commandCalls(ModifyDBProxyCommand)[0]?.args[0].input;
      expect(input?.SecurityGroups).toEqual(['sg-a', 'sg-elsewhere', 'sg-b']);
      expect(input?.Auth).toEqual([
        opened,
        elsewhere,
        { AuthScheme: 'SECRETS', SecretArn: newArn, IAMAuth: 'DISABLED' },
      ]);
    });

    it('should put the pool back when the proxy cannot be modified', async () => {
      const stored = { MaxConnectionsPercent: 100, MaxIdleConnectionsPercent: 50 };
      rdsMock.on(DescribeDBProxiesCommand).resolves({ DBProxies: [PROXY] });
      rdsMock.on(DescribeDBProxyTargetGroupsCommand).resolves({
        TargetGroups: [
          { TargetGroupName: 'default', IsDefault: true, ConnectionPoolConfig: stored },
        ],
      });
      rdsMock.on(ModifyDBProxyTargetGroupCommand).resolves({});
      rdsMock
        .on(ModifyDBProxyCommand)
        .rejects(rdsFault('DBProxyAlreadyExistsFault', 400, 'The name is taken.'));

      const response = await callRoute(routes(), '/proxies/lc-rds-proxy', 'PATCH', {
        newName: 'lc-rds-taken',
        connectionPool: { maxConnectionsPercent: 60 },
      });

      expect(response.body?.error).toMatchObject({ message: 'The name is taken.' });
      const pools = rdsMock
        .commandCalls(ModifyDBProxyTargetGroupCommand)
        .map((call) => call.args[0].input.ConnectionPoolConfig);
      expect(pools).toHaveLength(2);
      expect(pools[1]).toMatchObject(stored);
    });

    it('should delete the new proxy and role again when the target is refused', async () => {
      iamMock.on(CreateRoleCommand).resolves({
        Role: {
          RoleName: 'lc-rds-proxy-role',
          Arn: ROLE_ARN,
          Path: '/',
          RoleId: 'id',
          CreateDate: new Date(),
        },
      });
      iamMock.on(PutRolePolicyCommand).resolves({});
      iamMock.on(DeleteRolePolicyCommand).resolves({});
      iamMock.on(DeleteRoleCommand).resolves({});
      rdsMock.on(CreateDBProxyCommand).resolves({ DBProxy: PROXY });
      rdsMock
        .on(RegisterDBProxyTargetsCommand)
        .rejects(rdsFault('DBInstanceNotFoundFault', 404, 'DBInstance lc-rds-pg not found.'));
      rdsMock.on(DeleteDBProxyCommand).resolves({});

      const response = await callRoute(routes(), '/proxies', 'POST', createProxyBody());

      expect(response.status).toBe(404);
      expect(rdsMock.commandCalls(DeleteDBProxyCommand)).toHaveLength(1);
      expect(iamMock.commandCalls(DeleteRolePolicyCommand)).toHaveLength(1);
      expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
        RoleName: 'lc-rds-proxy-role',
      });
    });

    it('should delete a proxy', async () => {
      rdsMock.on(DeleteDBProxyCommand).resolves({});

      const response = await callRoute(routes(), '/proxies/lc-rds-proxy', 'DELETE');

      expect(response.status).toBe(204);
    });

    it('should list roles with the services they trust', async () => {
      iamMock.on(ListRolesCommand).resolves({
        Roles: [
          {
            RoleName: 'lc-rds-proxy-role',
            Arn: ROLE_ARN,
            Path: '/',
            RoleId: 'id',
            CreateDate: new Date('2026-11-21T08:00:00Z'),
            AssumeRolePolicyDocument: encodeURIComponent(
              JSON.stringify({ Statement: [{ Principal: { Service: 'rds.amazonaws.com' } }] }),
            ),
          },
        ],
      });

      const response = await callRoute(routes(), '/proxies/options/service-roles');

      expect(response.body?.roles).toEqual([
        {
          name: 'lc-rds-proxy-role',
          arn: ROLE_ARN,
          servicePrincipals: ['rds.amazonaws.com'],
          createdAt: '2026-11-21T08:00:00.000Z',
        },
      ]);
    });
  });

  describe('proxy endpoints', () => {
    const ENDPOINT: DBProxyEndpoint = {
      DBProxyEndpointName: 'lc-rds-ro',
      DBProxyEndpointArn: `arn:aws:rds:us-east-1:${ACCOUNT}:db-proxy-endpoint:lc-rds-ro`,
      DBProxyName: 'lc-rds-proxy',
      Status: 'available',
      TargetRole: 'READ_ONLY',
      IsDefault: false,
      Endpoint: '0.0.0.0:9319',
      VpcId: 'vpc-00000000000000001',
      VpcSubnetIds: SUBNETS,
      VpcSecurityGroupIds: ['sg-a', 'sg-elsewhere'],
    };

    it('should list the endpoints with an address that a client can dial', async () => {
      // Arrange
      rdsMock.on(DescribeDBProxyEndpointsCommand).resolves({ DBProxyEndpoints: [ENDPOINT] });

      // Act
      const response = await callRoute(routes(), '/proxies/lc-rds-proxy/endpoints');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body?.endpoints).toEqual([
        expect.objectContaining({
          name: 'lc-rds-ro',
          targetRole: 'READ_ONLY',
          isDefault: false,
          endpoint: { address: '127.0.0.1', port: 9319 },
        }),
      ]);
    });

    it('should create an endpoint and leave out an empty list of groups', async () => {
      // Arrange
      rdsMock.on(CreateDBProxyEndpointCommand).resolves({ DBProxyEndpoint: ENDPOINT });

      // Act
      const response = await callRoute(routes(), '/proxies/lc-rds-proxy/endpoints', 'POST', {
        name: 'lc-rds-ro',
        targetRole: 'READ_ONLY',
        subnetIds: SUBNETS,
        securityGroupIds: [],
      });

      // Assert
      expect(response.status).toBe(201);
      expect(rdsMock.commandCalls(CreateDBProxyEndpointCommand)[0]?.args[0].input).toEqual({
        DBProxyName: 'lc-rds-proxy',
        DBProxyEndpointName: 'lc-rds-ro',
        TargetRole: 'READ_ONLY',
        VpcSubnetIds: SUBNETS,
        VpcSecurityGroupIds: undefined,
      });
    });

    it('should keep a group that was added elsewhere, and send no group for a new name', async () => {
      // Arrange
      rdsMock.on(DescribeDBProxyEndpointsCommand).resolves({ DBProxyEndpoints: [ENDPOINT] });
      rdsMock.on(ModifyDBProxyEndpointCommand).resolves({ DBProxyEndpoint: ENDPOINT });
      const path = '/proxies/lc-rds-proxy/endpoints/lc-rds-ro';

      // Act
      await callRoute(routes(), path, 'PATCH', {
        securityGroupIds: ['sg-b'],
        loaded: { securityGroupIds: ['sg-a'] },
      });
      await callRoute(routes(), path, 'PATCH', { newName: 'lc-rds-reader' });

      // Assert
      const inputs = rdsMock
        .commandCalls(ModifyDBProxyEndpointCommand)
        .map((call) => call.args[0].input);
      expect(inputs).toEqual([
        { DBProxyEndpointName: 'lc-rds-ro', VpcSecurityGroupIds: ['sg-elsewhere', 'sg-b'] },
        { DBProxyEndpointName: 'lc-rds-ro', NewDBProxyEndpointName: 'lc-rds-reader' },
      ]);
    });

    it('should refuse to leave an endpoint or a proxy without a security group', async () => {
      const change = { securityGroupIds: [], loaded: { securityGroupIds: ['sg-a'] } };

      const endpoint = await callRoute(
        routes(),
        '/proxies/lc-rds-proxy/endpoints/lc-rds-ro',
        'PATCH',
        change,
      );
      const proxy = await callRoute(routes(), '/proxies/lc-rds-proxy', 'PATCH', change);

      expect([endpoint.status, proxy.status]).toEqual([400, 400]);
      expect(rdsMock.calls()).toHaveLength(0);
    });

    it('should delete an endpoint and refuse a name that RDS does not take', async () => {
      // Arrange
      rdsMock.on(DeleteDBProxyEndpointCommand).resolves({});

      // Act
      const deleted = await callRoute(
        routes(),
        '/proxies/lc-rds-proxy/endpoints/lc-rds-ro',
        'DELETE',
      );
      const refused = await callRoute(routes(), '/proxies/lc-rds-proxy/endpoints', 'POST', {
        name: '1-bad--',
        targetRole: 'READ_WRITE',
        subnetIds: SUBNETS,
        securityGroupIds: [],
      });

      // Assert
      expect(deleted.status).toBe(204);
      expect(rdsMock.commandCalls(DeleteDBProxyEndpointCommand)[0]?.args[0].input).toEqual({
        DBProxyEndpointName: 'lc-rds-ro',
      });
      expect(refused.status).toBe(400);
      expect(rdsMock.commandCalls(CreateDBProxyEndpointCommand)).toHaveLength(0);
    });
  });

  describe('insights', () => {
    it('should answer the DB load as one series without grouping', async () => {
      piMock.on(GetResourceMetricsCommand).resolves({
        MetricList: [
          {
            Key: { Metric: 'db.load.avg' },
            DataPoints: [{ Timestamp: new Date('2026-11-21T08:01:00Z'), Value: 0.5 }],
          },
        ],
      });

      const response = await callRoute(
        routes(),
        `/insights/${RESOURCE_ID}/db-load?${WINDOW}&periodSeconds=60`,
      );

      expect(response.status).toBe(200);
      expect(response.body?.series).toEqual([
        {
          id: 'db.load.avg',
          label: 'DB load',
          points: [{ timestamp: '2026-11-21T08:01:00.000Z', value: 0.5 }],
        },
      ]);
      const input = piMock.commandCalls(GetResourceMetricsCommand)[0]?.args[0].input;
      expect(input).toMatchObject({
        ServiceType: 'RDS',
        Identifier: RESOURCE_ID,
        PeriodInSeconds: 60,
      });
      expect(input?.MetricQueries).toEqual([{ Metric: 'db.load.avg' }]);
    });

    it('should refuse a period Performance Insights does not offer', async () => {
      const response = await callRoute(
        routes(),
        `/insights/${RESOURCE_ID}/db-load?${WINDOW}&periodSeconds=30`,
      );

      expect(response.status).toBe(400);
    });

    it('should answer the top wait events', async () => {
      piMock.on(DescribeDimensionKeysCommand).resolves({
        Keys: [{ Dimensions: { 'db.wait_event.name': 'CPU' }, Total: 0.25 }],
      });

      const response = await callRoute(
        routes(),
        `/insights/${RESOURCE_ID}/top?${WINDOW}&group=db.wait_event`,
      );

      expect(response.body?.keys).toEqual([
        { dimensions: { 'db.wait_event.name': 'CPU' }, total: 0.25 },
      ]);
    });
  });

  describe('integrations', () => {
    const INTEGRATION: Integration = {
      IntegrationName: 'lc-rds-int',
      IntegrationArn: INTEGRATION_ARN,
      SourceArn: CLUSTER_ARN,
      TargetArn: TARGET_ARN,
      Status: 'creating',
      Description: '',
      CreateTime: new Date('2026-11-21T08:59:35Z'),
      Tags: [{ Key: 'team', Value: 'data' }],
      Errors: [],
    };

    it('should list integrations', async () => {
      rdsMock.on(DescribeIntegrationsCommand).resolves({ Integrations: [INTEGRATION] });

      const response = await callRoute(routes(), '/integrations');

      expect(response.body?.integrations).toEqual([
        expect.objectContaining({
          name: 'lc-rds-int',
          status: 'creating',
          description: null,
          sourceArn: CLUSTER_ARN,
          tags: [{ key: 'team', value: 'data' }],
        }),
      ]);
    });

    it('should answer 404 when the emulator lists no integration for the name', async () => {
      rdsMock.on(DescribeIntegrationsCommand).resolves({ Integrations: [] });

      const response = await callRoute(routes(), '/integrations/lc-nope');

      expect(response.status).toBe(404);
    });

    it('should create, modify and delete an integration', async () => {
      rdsMock.on(CreateIntegrationCommand).resolves(INTEGRATION);
      rdsMock
        .on(ModifyIntegrationCommand)
        .resolves({ ...INTEGRATION, IntegrationName: 'lc-rds-new' });
      rdsMock.on(DeleteIntegrationCommand).resolves(INTEGRATION);

      const created = await callRoute(routes(), '/integrations', 'POST', {
        name: 'lc-rds-int',
        sourceArn: CLUSTER_ARN,
        targetArn: TARGET_ARN,
        dataFilter: 'include: appdb.*.*',
        tags: [{ key: 'team', value: 'data' }],
      });
      const modified = await callRoute(routes(), '/integrations/lc-rds-int', 'PATCH', {
        newName: 'lc-rds-new',
        description: 'Orders',
      });
      const deleted = await callRoute(routes(), '/integrations/lc-rds-new', 'DELETE');

      expect(created.status).toBe(201);
      expect(rdsMock.commandCalls(CreateIntegrationCommand)[0]?.args[0].input).toMatchObject({
        IntegrationName: 'lc-rds-int',
        DataFilter: 'include: appdb.*.*',
        Tags: [{ Key: 'team', Value: 'data' }],
      });
      expect(modified.body?.integration).toMatchObject({ name: 'lc-rds-new' });
      expect(rdsMock.commandCalls(ModifyIntegrationCommand)[0]?.args[0].input).toMatchObject({
        IntegrationIdentifier: 'lc-rds-int',
        IntegrationName: 'lc-rds-new',
        Description: 'Orders',
      });
      expect(deleted.status).toBe(204);
    });

    describe('encryption settings', () => {
      const KEY_ARN = `arn:aws:kms:us-east-1:${ACCOUNT}:key/key-1`;
      const BODY = {
        name: 'lc-rds-int',
        sourceArn: CLUSTER_ARN,
        targetArn: TARGET_ARN,
        tags: [],
      };

      it('should encrypt with the chosen key and its encryption context', async () => {
        // Arrange
        const encryptionContext = { Department: 'Analytics' };
        rdsMock.on(CreateIntegrationCommand).resolves({
          ...INTEGRATION,
          KMSKeyId: KEY_ARN,
          AdditionalEncryptionContext: encryptionContext,
        });

        // Act
        const created = await callRoute(routes(), '/integrations', 'POST', {
          ...BODY,
          kmsKeyId: KEY_ARN,
          encryptionContext,
        });

        // Assert
        expect(created.status).toBe(201);
        expect(rdsMock.commandCalls(CreateIntegrationCommand)[0]?.args[0].input).toMatchObject({
          KMSKeyId: KEY_ARN,
          AdditionalEncryptionContext: encryptionContext,
        });
        expect(created.body?.integration).toMatchObject({ kmsKeyId: KEY_ARN, encryptionContext });
      });

      it('should leave the key to RDS when none was chosen', async () => {
        // Arrange
        rdsMock.on(CreateIntegrationCommand).resolves(INTEGRATION);

        // Act
        const created = await callRoute(routes(), '/integrations', 'POST', BODY);

        // Assert
        const input = rdsMock.commandCalls(CreateIntegrationCommand)[0]?.args[0].input;
        expect(input?.KMSKeyId).toBeUndefined();
        expect(input?.AdditionalEncryptionContext).toBeUndefined();
        expect(created.body?.integration).toMatchObject({ kmsKeyId: null, encryptionContext: {} });
      });

      it.each([
        { reason: 'a context without a key', settings: { encryptionContext: { a: '1' } } },
        {
          reason: 'more than 6 pairs',
          settings: {
            kmsKeyId: KEY_ARN,
            encryptionContext: { a: '', b: '', c: '', d: '', e: '', f: '', g: '' },
          },
        },
        {
          reason: 'an empty name',
          settings: { kmsKeyId: KEY_ARN, encryptionContext: { '': 'x' } },
        },
      ])('should refuse $reason', async ({ settings }) => {
        // Act
        const response = await callRoute(routes(), '/integrations', 'POST', {
          ...BODY,
          ...settings,
        });

        // Assert
        expect(response.status).toBe(400);
        expect(rdsMock.commandCalls(CreateIntegrationCommand)).toHaveLength(0);
      });
    });

    it('should refuse a new filter when somebody changed the stored one', async () => {
      rdsMock
        .on(DescribeIntegrationsCommand)
        .resolves({ Integrations: [{ ...INTEGRATION, DataFilter: 'include: other.*.*' }] });

      const response = await callRoute(routes(), '/integrations/lc-rds-int', 'PATCH', {
        dataFilter: 'include: mine.*.*',
        loaded: { dataFilter: null },
      });

      expect(response.status).toBe(409);
      expect(rdsMock.commandCalls(ModifyIntegrationCommand)).toHaveLength(0);
    });

    it('should refuse a target shorter than an ARN', async () => {
      const response = await callRoute(routes(), '/integrations', 'POST', {
        name: 'lc-rds-int',
        sourceArn: CLUSTER_ARN,
        targetArn: 'arn:aws:s3:::x',
        tags: [],
      });

      expect(response.status).toBe(400);
    });
  });
});
