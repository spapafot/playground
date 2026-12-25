import {
  AuthorizeSecurityGroupIngressCommand,
  CreateSecurityGroupCommand,
  DeleteSecurityGroupCommand,
  DescribeSecurityGroupsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import { IAMClient, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import {
  GetFunctionConfigurationCommand,
  LambdaClient,
  UpdateFunctionConfigurationCommand,
} from '@aws-sdk/client-lambda';
import {
  DescribeDBClustersCommand,
  DescribeDBInstancesCommand,
  DescribeDBSubnetGroupsCommand,
  ModifyDBInstanceCommand,
  RDSClient,
} from '@aws-sdk/client-rds';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  TEST_FUNCTION_NAME,
  withApiErrors,
} from '../lambda-test-context.js';
import { apiError } from '../lambda-common.js';
import { createRdsDatabasesRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const iamMock = mockClient(IAMClient);
const lambdaMock = mockClient(LambdaClient);
const rdsMock = mockClient(RDSClient);
const PATH = `/functions/${TEST_FUNCTION_NAME}/rds-databases`;
const VPC_ID = 'vpc-1';
const DATABASE = {
  kind: 'instance',
  identifier: 'orders-db',
  engine: 'postgres',
  status: 'available',
  endpoint: '127.0.0.1',
  port: 5432,
  securityGroupIds: ['sg-db'],
};
const routes = withApiErrors(createRdsDatabasesRoutes(createTestLambdaContext()));

beforeEach(() => {
  for (const mock of [ec2Mock, iamMock, lambdaMock, rdsMock]) mock.reset();
  iamMock.on(PutRolePolicyCommand).resolves({});
  lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
  lambdaMock.on(UpdateFunctionConfigurationCommand).resolves({});
  rdsMock.on(DescribeDBInstancesCommand).resolves({
    DBInstances: [
      {
        DBInstanceIdentifier: 'orders-db',
        Engine: 'postgres',
        DBInstanceStatus: 'available',
        Endpoint: { Address: '127.0.0.1', Port: 5432 },
        DBSubnetGroup: { DBSubnetGroupName: 'default' },
        VpcSecurityGroups: [{ VpcSecurityGroupId: 'sg-db' }],
      },
      { DBInstanceIdentifier: 'member-1', DBClusterIdentifier: 'a-cluster' },
    ],
  });
  rdsMock.on(DescribeDBClustersCommand).resolves({ DBClusters: [] });
  rdsMock.on(DescribeDBSubnetGroupsCommand).resolves({
    DBSubnetGroups: [{ VpcId: VPC_ID, Subnets: [{ SubnetIdentifier: 'subnet-1' }] }],
  });
  rdsMock.on(ModifyDBInstanceCommand).resolves({});
  ec2Mock
    .on(DescribeSecurityGroupsCommand)
    .resolves({ SecurityGroups: [{ GroupId: 'sg-old', GroupName: 'lambda-rds-1' }] });
  ec2Mock
    .on(CreateSecurityGroupCommand)
    .resolvesOnce({ GroupId: 'sg-function' })
    .resolvesOnce({ GroupId: 'sg-database' });
  ec2Mock.on(AuthorizeSecurityGroupIngressCommand).resolves({});
  ec2Mock.on(DeleteSecurityGroupCommand).resolves({});
});

describe('GET /rds-databases', () => {
  it('should list instances and leave out the members of a cluster', async () => {
    const response = await callRoute(routes, '/rds-databases');

    expect(response.body).toEqual({ databases: [DATABASE] });
  });
});

describe('POST /functions/:name/rds-databases', () => {
  it('should join the VPC and open the port between two new security groups', async () => {
    // Act
    const response = await callRoute(routes, PATH, 'POST', {
      kind: 'instance',
      identifier: 'orders-db',
    });

    // Assert
    expect(response).toEqual({ status: 201, body: { database: DATABASE } });
    expect(
      ec2Mock.commandCalls(CreateSecurityGroupCommand).map((call) => call.args[0].input.GroupName),
    ).toEqual(['lambda-rds-2', 'rds-lambda-2']);
    expect(
      ec2Mock.commandCalls(AuthorizeSecurityGroupIngressCommand)[0]?.args[0].input,
    ).toMatchObject({
      GroupId: 'sg-database',
      IpPermissions: [
        { FromPort: 5432, ToPort: 5432, UserIdGroupPairs: [{ GroupId: 'sg-function' }] },
      ],
    });
    expect(
      lambdaMock.commandCalls(UpdateFunctionConfigurationCommand)[0]?.args[0].input.VpcConfig,
    ).toEqual({ SubnetIds: ['subnet-1'], SecurityGroupIds: ['sg-function'] });
    expect(rdsMock.commandCalls(ModifyDBInstanceCommand)[0]?.args[0].input).toMatchObject({
      DBInstanceIdentifier: 'orders-db',
      VpcSecurityGroupIds: ['sg-db', 'sg-database'],
    });
    expect(iamMock.commandCalls(PutRolePolicyCommand)).toHaveLength(1);
  });

  it('should remove the new security groups when the function refuses the VPC', async () => {
    // Arrange
    lambdaMock
      .on(UpdateFunctionConfigurationCommand)
      .rejects(apiError('ResourceConflictException', 409, 'busy'));

    // Act
    const response = await callRoute(routes, PATH, 'POST', {
      kind: 'instance',
      identifier: 'orders-db',
    });

    // Assert
    expect(response.status).toBe(409);
    expect(
      ec2Mock.commandCalls(DeleteSecurityGroupCommand).map((call) => call.args[0].input.GroupId),
    ).toEqual(['sg-database', 'sg-function']);
    expect(rdsMock.commandCalls(ModifyDBInstanceCommand)).toHaveLength(0);
  });

  describe('when the database refuses its new security group', () => {
    const VPC_CONFIG = {
      SubnetIds: ['subnet-own'],
      SecurityGroupIds: ['sg-own'],
      Ipv6AllowedForDualStack: true,
    };

    beforeEach(() => {
      lambdaMock
        .on(GetFunctionConfigurationCommand)
        .resolves(activeConfiguration({ VpcConfig: { ...VPC_CONFIG, VpcId: VPC_ID } }));
      rdsMock
        .on(ModifyDBInstanceCommand)
        .rejects(apiError('InvalidDBInstanceState', 400, 'The instance is not available.'));
    });

    const connect = () =>
      callRoute(routes, PATH, 'POST', { kind: 'instance', identifier: 'orders-db' });

    it('should put the VPC settings of the function back', async () => {
      const response = await connect();

      expect(response.status).toBe(400);
      expect(
        lambdaMock
          .commandCalls(UpdateFunctionConfigurationCommand)
          .map((call) => call.args[0].input.VpcConfig),
      ).toEqual([{ ...VPC_CONFIG, SecurityGroupIds: ['sg-own', 'sg-function'] }, VPC_CONFIG]);
      expect(
        ec2Mock.commandCalls(DeleteSecurityGroupCommand).map((call) => call.args[0].input.GroupId),
      ).toEqual(['sg-database', 'sg-function']);
    });

    it('should say what stayed when the function cannot get its settings back', async () => {
      lambdaMock
        .on(UpdateFunctionConfigurationCommand)
        .resolvesOnce({})
        .rejects(apiError('ResourceConflictException', 409, 'busy'));

      const response = await connect();

      expect(response).toMatchObject({
        body: {
          error: {
            message:
              'The instance is not available. The function still has the security group sg-function. The database was not connected.',
          },
        },
      });
    });
  });

  it('should refuse a database in another VPC', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(
      activeConfiguration({
        VpcConfig: { VpcId: 'vpc-2', SubnetIds: ['subnet-9'], SecurityGroupIds: ['sg-9'] },
      }),
    );

    // Act
    const response = await callRoute(routes, PATH, 'POST', {
      kind: 'instance',
      identifier: 'orders-db',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(ec2Mock.commandCalls(CreateSecurityGroupCommand)).toHaveLength(0);
  });

  it('should answer 404 for a missing database', async () => {
    const response = await callRoute(routes, PATH, 'POST', {
      kind: 'cluster',
      identifier: 'orders-db',
    });

    expect(response.status).toBe(404);
  });
});

describe('GET /functions/:name/rds-databases', () => {
  it('should list only databases that let the function in', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(
      activeConfiguration({
        VpcConfig: { VpcId: VPC_ID, SubnetIds: ['subnet-1'], SecurityGroupIds: ['sg-function'] },
      }),
    );
    ec2Mock.on(DescribeSecurityGroupsCommand).resolves({
      SecurityGroups: [
        {
          GroupId: 'sg-db',
          IpPermissions: [{ UserIdGroupPairs: [{ GroupId: 'sg-function' }] }],
        },
      ],
    });

    // Act
    const response = await callRoute(routes, PATH);

    // Assert
    expect(response.body).toEqual({ databases: [DATABASE] });
  });

  it('should answer an empty list for a function outside a VPC', async () => {
    const response = await callRoute(routes, PATH);

    expect(response.body).toEqual({ databases: [] });
    expect(rdsMock.calls()).toHaveLength(0);
  });
});
