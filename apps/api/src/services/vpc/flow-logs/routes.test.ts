import {
  CreateFlowLogsCommand,
  DeleteFlowLogsCommand,
  DescribeFlowLogsCommand,
  EC2Client,
} from '@aws-sdk/client-ec2';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
  ListRolesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../vpc-test-context.js';
import { FLOW_LOGS_ROLE_DESCRIPTION } from './flow-log-role.js';
import { createFlowLogsRoutes, createServiceRolesRoutes } from './routes.js';

const ec2Mock = mockClient(EC2Client);
const iamMock = mockClient(IAMClient);
const ROLE_ARN = 'arn:aws:iam::000000000000:role/service-role/flow-logs';

const S3_DESTINATION = {
  type: 's3',
  bucketArn: 'arn:aws:s3:::flow-logs/app/',
  hiveCompatiblePartitions: true,
  perHourPartition: false,
};

function logsDestination(role: object): object {
  return { type: 'cloud-watch-logs', logGroupName: '/vpc/flow', role };
}

function createInput(overrides: object = {}): object {
  return {
    resourceIds: ['vpc-0a'],
    trafficType: 'ALL',
    maxAggregationInterval: 600,
    destination: logsDestination({ roleArn: ROLE_ARN }),
    ...overrides,
  };
}

function call(path: string, method?: string, body?: unknown) {
  return callRoutes(createFlowLogsRoutes(createTestContext()), path, method, body);
}

function serviceError(name: string): Error {
  return Object.assign(new Error(name), { name, $metadata: { httpStatusCode: 400 } });
}

beforeEach(() => {
  ec2Mock.reset();
  iamMock.reset();
  ec2Mock.on(CreateFlowLogsCommand).resolves({ FlowLogIds: ['fl-0a'], Unsuccessful: [] });
  iamMock.on(GetRoleCommand).resolves({});
});

describe('GET /api/vpc/flow-logs', () => {
  it('should list the flow logs of one resource', async () => {
    // Arrange
    ec2Mock.on(DescribeFlowLogsCommand).resolves({
      FlowLogs: [
        {
          FlowLogId: 'fl-0a',
          ResourceId: 'vpc-0a',
          TrafficType: 'ALL',
          LogDestinationType: 'cloud-watch-logs',
          LogGroupName: '/vpc/flow',
          DeliverLogsPermissionArn: ROLE_ARN,
          MaxAggregationInterval: 60,
          LogFormat: '${version}',
          FlowLogStatus: 'ACTIVE',
          DeliverLogsStatus: 'SUCCESS',
          CreationTime: new Date('2026-12-22T10:00:00Z'),
          Tags: [{ Key: 'Name', Value: 'all' }],
        },
        {
          FlowLogId: 'fl-0b',
          LogDestinationType: 's3',
          LogDestination: 'arn:aws:s3:::flow-logs',
          DestinationOptions: { FileFormat: 'parquet' },
        },
      ],
    });

    // Act
    const { status, body } = await call('/?resourceId=vpc-0a');

    // Assert
    expect(status).toBe(200);
    expect(ec2Mock.commandCalls(DescribeFlowLogsCommand)[0]?.args[0].input).toMatchObject({
      Filter: [{ Name: 'resource-id', Values: ['vpc-0a'] }],
    });
    expect(body).toMatchObject({
      flowLogs: [
        {
          flowLogId: 'fl-0a',
          name: 'all',
          resourceId: 'vpc-0a',
          destination: '/vpc/flow',
          roleArn: ROLE_ARN,
          maxAggregationInterval: 60,
          status: 'ACTIVE',
          createdAt: '2026-12-22T10:00:00.000Z',
        },
        { flowLogId: 'fl-0b', destination: 'arn:aws:s3:::flow-logs', fileFormat: 'parquet' },
      ],
    });
  });

  it('should refuse an ID that cannot have flow logs', async () => {
    const { status } = await call('/?resourceId=igw-0a');

    expect(status).toBe(400);
  });
});

describe('POST /api/vpc/flow-logs', () => {
  it('should create a flow log with an existing role after it looked the role up', async () => {
    // Act
    const { status, body } = await call('/', 'POST', createInput({ name: 'all' }));

    // Assert
    expect(status).toBe(201);
    expect(body).toEqual({ flowLogIds: ['fl-0a'] });
    expect(iamMock.commandCalls(GetRoleCommand)[0]?.args[0].input.RoleName).toBe('flow-logs');
    expect(ec2Mock.commandCalls(CreateFlowLogsCommand)[0]?.args[0].input).toEqual({
      ResourceIds: ['vpc-0a'],
      ResourceType: 'VPC',
      TrafficType: 'ALL',
      MaxAggregationInterval: 600,
      LogFormat: undefined,
      TagSpecifications: [{ ResourceType: 'vpc-flow-log', Tags: [{ Key: 'Name', Value: 'all' }] }],
      LogDestinationType: 'cloud-watch-logs',
      LogGroupName: '/vpc/flow',
      DeliverLogsPermissionArn: ROLE_ARN,
    });
  });

  it('should refuse a role that does not exist, because EC2 accepts it', async () => {
    // Arrange
    iamMock.on(GetRoleCommand).rejects(serviceError('NoSuchEntityException'));

    // Act
    const { status, body } = await call('/', 'POST', createInput());

    // Assert
    expect(status).toBe(400);
    expect(body).toMatchObject({ error: { code: 'InvalidRole' } });
    expect(ec2Mock.commandCalls(CreateFlowLogsCommand)).toHaveLength(0);
  });

  it('should create a flow log for a transit gateway without a traffic type', async () => {
    // Act
    const { status } = await call(
      '/',
      'POST',
      createInput({
        resourceIds: ['tgw-0a'],
        trafficType: undefined,
        maxAggregationInterval: 60,
      }),
    );

    // Assert
    expect(status).toBe(201);
    const { input } = ec2Mock.commandCalls(CreateFlowLogsCommand)[0]?.args[0] ?? {};
    expect(input).toMatchObject({ ResourceIds: ['tgw-0a'], ResourceType: 'TransitGateway' });
    expect(input?.TrafficType).toBeUndefined();
  });

  it.each([
    ['a VPC without a traffic type', { trafficType: undefined }],
    [
      'a transit gateway with a traffic type',
      { resourceIds: ['tgw-0a'], maxAggregationInterval: 60 },
    ],
    ['a transit gateway with 10 minutes', { resourceIds: ['tgw-0a'], trafficType: undefined }],
    ['a VPC and a transit gateway', { resourceIds: ['vpc-0a', 'tgw-0a'] }],
    [
      'an attachment of a transit gateway',
      { resourceIds: ['tgw-attach-0a'], trafficType: undefined, maxAggregationInterval: 60 },
    ],
  ])('should refuse %s', async (_case, overrides) => {
    const { status } = await call('/', 'POST', createInput(overrides));

    expect(status).toBe(400);
    expect(ec2Mock.commandCalls(CreateFlowLogsCommand)).toHaveLength(0);
  });

  it('should ask for Parquet files and refuse an unknown file format', async () => {
    // Arrange
    const create = (fileFormat: string) =>
      call('/', 'POST', createInput({ destination: { ...S3_DESTINATION, fileFormat } }));

    // Act
    const parquet = await create('parquet');
    const unknown = await create('orc');

    // Assert
    expect([parquet.status, unknown.status]).toEqual([201, 400]);
    const calls = ec2Mock.commandCalls(CreateFlowLogsCommand);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args[0].input.DestinationOptions?.FileFormat).toBe('parquet');
  });

  it('should send the bucket and its options for an S3 destination without a role', async () => {
    // Act
    const { status } = await call(
      '/',
      'POST',
      createInput({
        resourceIds: ['subnet-0a', 'subnet-0b'],
        destination: S3_DESTINATION,
        logFormat: '${vpc-id} ${action}',
      }),
    );

    // Assert
    expect(status).toBe(201);
    expect(ec2Mock.commandCalls(CreateFlowLogsCommand)[0]?.args[0].input).toMatchObject({
      ResourceIds: ['subnet-0a', 'subnet-0b'],
      ResourceType: 'Subnet',
      LogFormat: '${vpc-id} ${action}',
      LogDestinationType: 's3',
      LogDestination: 'arn:aws:s3:::flow-logs/app/',
      DestinationOptions: {
        FileFormat: 'plain-text',
        HiveCompatiblePartitions: true,
        PerHourPartition: false,
      },
    });
    expect(iamMock.calls()).toHaveLength(0);
  });

  it('should create the new role before the flow log', async () => {
    // Arrange
    iamMock.on(GetRoleCommand).rejects(serviceError('NoSuchEntityException'));
    iamMock.on(CreateRoleCommand).resolves({ Role: { Arn: ROLE_ARN } as never });

    // Act
    const { status } = await call(
      '/',
      'POST',
      createInput({ destination: logsDestination({ newRoleName: 'flow-logs' }) }),
    );

    // Assert
    expect(status).toBe(201);
    expect(iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input).toMatchObject({
      RoleName: 'flow-logs',
      Description: FLOW_LOGS_ROLE_DESCRIPTION,
      AssumeRolePolicyDocument: expect.stringContaining('vpc-flow-logs.amazonaws.com'),
    });
    expect(iamMock.commandCalls(PutRolePolicyCommand)).toHaveLength(1);
    expect(
      ec2Mock.commandCalls(CreateFlowLogsCommand)[0]?.args[0].input.DeliverLogsPermissionArn,
    ).toBe(ROLE_ARN);
  });

  it('should delete the new role again when the flow log is refused', async () => {
    // Arrange
    iamMock.on(CreateRoleCommand).resolves({ Role: { Arn: ROLE_ARN } as never });
    iamMock
      .on(GetRoleCommand)
      .rejectsOnce(serviceError('NoSuchEntityException'))
      .resolves({ Role: { Description: FLOW_LOGS_ROLE_DESCRIPTION } as never });
    iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: [] });
    ec2Mock.on(CreateFlowLogsCommand).rejects(serviceError('FlowLogAlreadyExists'));

    // Act
    const { status, body } = await call(
      '/',
      'POST',
      createInput({ destination: logsDestination({ newRoleName: 'flow-logs' }) }),
    );

    // Assert
    expect(status).toBe(400);
    expect(body).toMatchObject({ error: { code: 'FlowLogAlreadyExists' } });
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input.RoleName).toBe('flow-logs');
  });

  it('should keep a role that was there before, also one that Playground made', async () => {
    // Arrange
    iamMock
      .on(GetRoleCommand)
      .resolves({ Role: { Description: FLOW_LOGS_ROLE_DESCRIPTION } as never });

    // Act
    const { status, body } = await call(
      '/',
      'POST',
      createInput({ destination: logsDestination({ newRoleName: 'flow-logs' }) }),
    );

    // Assert
    expect(status).toBe(400);
    expect(body).toMatchObject({ error: { code: 'RoleNameTaken' } });
    expect(iamMock.commandCalls(CreateRoleCommand)).toHaveLength(0);
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(0);
  });

  it('should report a refused resource and delete the flow logs of the others', async () => {
    // Arrange
    ec2Mock.on(CreateFlowLogsCommand).resolves({
      FlowLogIds: ['fl-0a'],
      Unsuccessful: [
        { ResourceId: 'vpc-0b', Error: { Code: '400', Message: 'LogDestination does not exist' } },
      ],
    });

    // Act
    const { status, body } = await call(
      '/',
      'POST',
      createInput({ resourceIds: ['vpc-0a', 'vpc-0b'], destination: S3_DESTINATION }),
    );

    // Assert
    expect(status).toBe(400);
    expect(body).toMatchObject({ error: { message: 'LogDestination does not exist' } });
    expect(ec2Mock.commandCalls(DeleteFlowLogsCommand)[0]?.args[0].input).toEqual({
      FlowLogIds: ['fl-0a'],
    });
  });

  it.each([
    ['resources of two kinds', { resourceIds: ['vpc-0a', 'subnet-0a'] }],
    ['another aggregation interval', { maxAggregationInterval: 90 }],
    ['no role', { destination: logsDestination({}) }],
    ['a bucket name', { destination: { ...S3_DESTINATION, bucketArn: 'flow-logs' } }],
    ['a misspelled setting', { destination: { ...S3_DESTINATION, fileFormats: 'parquet' } }],
  ])('should refuse %s', async (_case, overrides) => {
    const { status } = await call('/', 'POST', createInput(overrides));

    expect(status).toBe(400);
    expect(ec2Mock.commandCalls(CreateFlowLogsCommand)).toHaveLength(0);
  });
});

describe('DELETE /api/vpc/flow-logs/:flowLogId', () => {
  it('should delete the flow log and answer 404 for a missing one', async () => {
    // Arrange
    ec2Mock
      .on(DeleteFlowLogsCommand)
      .resolvesOnce({ Unsuccessful: [] })
      .rejects(serviceError('InvalidFlowLogId.NotFound'));

    // Act
    const deleted = await call('/fl-0a', 'DELETE');
    const missing = await call('/fl-0a', 'DELETE');

    // Assert
    expect([deleted.status, missing.status]).toEqual([204, 404]);
  });
});

describe('GET /api/vpc/service-roles', () => {
  it('should list the roles with the services that can assume them', async () => {
    // Arrange
    const trust = {
      Statement: [{ Effect: 'Allow', Principal: { Service: 'vpc-flow-logs.amazonaws.com' } }],
    };
    iamMock.on(ListRolesCommand).resolves({
      Roles: [
        {
          RoleName: 'flow-logs',
          Arn: ROLE_ARN,
          AssumeRolePolicyDocument: encodeURIComponent(JSON.stringify(trust)),
        } as never,
      ],
    });

    // Act
    const { body } = await callRoutes(createServiceRolesRoutes(createTestContext()), '/');

    // Assert
    expect(body).toMatchObject({
      roles: [{ name: 'flow-logs', servicePrincipals: ['vpc-flow-logs.amazonaws.com'] }],
    });
  });
});
