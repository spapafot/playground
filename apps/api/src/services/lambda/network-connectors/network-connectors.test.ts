import { DescribeSubnetsCommand, EC2Client } from '@aws-sdk/client-ec2';
import { AttachRolePolicyCommand, CreateRoleCommand, IAMClient } from '@aws-sdk/client-iam';
import {
  CreateNetworkConnectorCommand,
  DeleteNetworkConnectorCommand,
  GetNetworkConnectorCommand,
  LambdaCoreClient,
  ListNetworkConnectorsCommand,
  ListNetworkConnectorVersionsCommand,
  UpdateNetworkConnectorCommand,
} from '@aws-sdk/client-lambda-core';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiError } from '../lambda-common.js';
import {
  callRoute,
  createTestLambdaContext,
  TEST_ACCOUNT_ID,
  TEST_REGION,
  TEST_ROLE_ARN,
  withApiErrors,
} from '../lambda-test-context.js';
import { createNetworkConnectorsRoutes } from './routes.js';

const coreMock = mockClient(LambdaCoreClient);
const iamMock = mockClient(IAMClient);
const ec2Mock = mockClient(EC2Client);
const routes = withApiErrors(createNetworkConnectorsRoutes(createTestLambdaContext()));

const NAME = 'egress';
const ARN = `arn:aws:lambda:${TEST_REGION}:${TEST_ACCOUNT_ID}:network-connector:nc-0000000000000001`;
const LAST_MODIFIED = '2026-12-18T07:43:26.447Z';
const versionArn = (version: number) => `${ARN}:${version}`;
const OPERATOR_POLICY_ARN = 'arn:aws:iam::aws:policy/AWSLambdaNetworkConnectorOperatorPolicy';
const SETTINGS = {
  subnetIds: ['subnet-1'],
  securityGroupIds: ['sg-1'],
  networkProtocol: 'IPv4',
  computeResourceType: 'MicroVm',
};
const AWS_CONFIGURATION = {
  VpcEgressConfiguration: {
    SubnetIds: ['subnet-1'],
    SecurityGroupIds: ['sg-1'],
    NetworkProtocol: 'IPv4' as const,
    AssociatedComputeResourceTypes: ['MicroVm' as const],
  },
};

describe('Lambda network connector routes', () => {
  beforeEach(() => {
    coreMock.reset();
    iamMock.reset();
    ec2Mock.reset();
  });

  it('should list the connectors on every page', async () => {
    coreMock
      .on(ListNetworkConnectorsCommand)
      .resolvesOnce({
        NetworkConnectors: [
          {
            Name: NAME,
            Arn: ARN,
            Id: 'nc-0000000000000001',
            Type: 'VPC_EGRESS',
            State: 'ACTIVE',
            LatestVersion: 2,
            LastModified: new Date(LAST_MODIFIED),
          },
        ],
        NextMarker: 'next',
      })
      .resolvesOnce({ NetworkConnectors: [] });

    const response = await callRoute(routes, '/network-connectors');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      networkConnectors: [
        {
          name: NAME,
          arn: ARN,
          id: 'nc-0000000000000001',
          type: 'VPC_EGRESS',
          state: 'ACTIVE',
          latestVersion: 2,
          lastModified: LAST_MODIFIED,
        },
      ],
    });
    expect(coreMock.commandCalls(ListNetworkConnectorsCommand)[1]?.args[0].input.Marker).toBe(
      'next',
    );
  });

  it('should keep only the connectors that serve the given compute resource type', async () => {
    const otherArn = ARN.replace('0001', '0002');
    const bothArn = ARN.replace('0001', '0003');
    coreMock.on(ListNetworkConnectorsCommand).resolves({
      NetworkConnectors: [
        { Name: 'microvms', Arn: ARN, Id: 'nc-1', Type: 'VPC_EGRESS' },
        { Name: 'web', Arn: otherArn, Id: 'nc-2', Type: 'VPC_EGRESS' },
        { Name: 'both', Arn: bothArn, Id: 'nc-3', Type: 'VPC_EGRESS' },
      ],
    });
    const configurationFor = (types?: ('MicroVm' | 'WebFunction')[]) => ({
      Configuration: {
        VpcEgressConfiguration: {
          ...AWS_CONFIGURATION.VpcEgressConfiguration,
          AssociatedComputeResourceTypes: types,
        },
      },
    });
    coreMock
      .on(GetNetworkConnectorCommand, { Identifier: ARN })
      .resolves(configurationFor(['MicroVm']));
    coreMock
      .on(GetNetworkConnectorCommand, { Identifier: otherArn })
      .resolves(configurationFor(['WebFunction']));
    coreMock.on(GetNetworkConnectorCommand, { Identifier: bothArn }).resolves(configurationFor());

    const response = await callRoute(routes, '/network-connectors?serves=WebFunction');

    const { networkConnectors } = response.body as { networkConnectors: { name: string }[] };
    expect(networkConnectors.map((connector) => connector.name)).toEqual(['web', 'both']);
  });

  it('should return the connector settings, its VPC and its versions, newest first', async () => {
    ec2Mock
      .on(DescribeSubnetsCommand)
      .resolves({ Subnets: [{ SubnetId: 'subnet-1', VpcId: 'vpc-1' }] });
    coreMock.on(GetNetworkConnectorCommand).resolves({
      Name: NAME,
      Arn: ARN,
      Id: 'nc-0000000000000001',
      LatestVersion: 2,
      Configuration: AWS_CONFIGURATION,
      OperatorRole: TEST_ROLE_ARN,
      State: 'ACTIVE',
      StateReason: 'Update initiated',
      LastModified: new Date(LAST_MODIFIED),
    });
    coreMock.on(ListNetworkConnectorVersionsCommand).resolves({
      NetworkConnectorVersions: [
        {
          Arn: ARN,
          VersionArn: versionArn(1),
          Name: NAME,
          Id: 'nc-1',
          Version: 1,
          State: 'ACTIVE',
        },
        {
          Arn: ARN,
          VersionArn: versionArn(2),
          Name: NAME,
          Id: 'nc-1',
          Version: 2,
          State: 'ACTIVE',
        },
      ],
    });

    const response = await callRoute(routes, `/network-connectors/${NAME}`);

    expect(response.status).toBe(200);
    expect(response.body?.networkConnector).toMatchObject({
      ...SETTINGS,
      vpcId: 'vpc-1',
      operatorRoleArn: TEST_ROLE_ARN,
      stateReason: 'Update initiated',
      versions: [
        { version: 2, state: 'ACTIVE' },
        { version: 1, state: 'ACTIVE' },
      ],
    });
  });

  it('should create the connector with a new role that has the operator policy', async () => {
    iamMock.on(CreateRoleCommand).resolves({
      Role: {
        Arn: TEST_ROLE_ARN,
        RoleName: 'r',
        Path: '/',
        RoleId: 'id',
        CreateDate: new Date(),
      },
    });
    coreMock.on(CreateNetworkConnectorCommand).resolves({
      Arn: ARN,
      Name: NAME,
      Id: 'nc-0000000000000001',
      Version: 1,
      State: 'PENDING',
    });

    const response = await callRoute(routes, '/network-connectors', 'POST', {
      name: NAME,
      ...SETTINGS,
      operatorRole: { type: 'create' },
    });

    expect(response.status).toBe(201);
    expect(iamMock.commandCalls(AttachRolePolicyCommand)[0]?.args[0].input.PolicyArn).toBe(
      OPERATOR_POLICY_ARN,
    );
    expect(coreMock.commandCalls(CreateNetworkConnectorCommand)[0]?.args[0].input).toEqual({
      Name: NAME,
      Configuration: AWS_CONFIGURATION,
      OperatorRole: TEST_ROLE_ARN,
    });
  });

  it('should keep the settings that the save does not name', async () => {
    const ElasticIpConfiguration = { AllocationIds: ['eipalloc-1'] } as never;
    coreMock.on(GetNetworkConnectorCommand).resolves({
      Configuration: {
        VpcEgressConfiguration: {
          ...AWS_CONFIGURATION.VpcEgressConfiguration,
          ElasticIpConfiguration,
        },
      },
    });
    coreMock.on(UpdateNetworkConnectorCommand).resolves({});

    const response = await callRoute(routes, `/network-connectors/${NAME}`, 'PUT', {
      networkProtocol: 'DualStack',
      loaded: SETTINGS,
    });

    expect(response.status).toBe(204);
    const input = coreMock.commandCalls(UpdateNetworkConnectorCommand)[0]?.args[0].input;
    expect(input?.Configuration?.VpcEgressConfiguration).toEqual({
      ...AWS_CONFIGURATION.VpcEgressConfiguration,
      NetworkProtocol: 'DualStack',
      ElasticIpConfiguration,
    });
  });

  it('should refuse a save that was built from older settings', async () => {
    coreMock.on(GetNetworkConnectorCommand).resolves({ Configuration: AWS_CONFIGURATION });

    const response = await callRoute(routes, `/network-connectors/${NAME}`, 'PUT', {
      networkProtocol: 'DualStack',
      loaded: { ...SETTINGS, subnetIds: ['subnet-2'] },
    });

    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(coreMock.commandCalls(UpdateNetworkConnectorCommand)).toHaveLength(0);
  });

  it('should leave out the resource type when the connector serves both', async () => {
    coreMock.on(GetNetworkConnectorCommand).resolves({ Configuration: AWS_CONFIGURATION });
    coreMock.on(UpdateNetworkConnectorCommand).resolves({ Arn: ARN, Name: NAME, Id: 'nc-1' });

    const response = await callRoute(routes, `/network-connectors/${NAME}`, 'PUT', {
      ...SETTINGS,
      networkProtocol: null,
      computeResourceType: null,
    });

    expect(response.status).toBe(204);
    expect(coreMock.commandCalls(UpdateNetworkConnectorCommand)[0]?.args[0].input).toEqual({
      Identifier: NAME,
      Configuration: {
        VpcEgressConfiguration: { SubnetIds: ['subnet-1'], SecurityGroupIds: ['sg-1'] },
      },
    });
  });

  it('should answer 409 when the name is taken', async () => {
    coreMock
      .on(CreateNetworkConnectorCommand)
      .rejects(apiError('ResourceConflictException', 409, 'already exists'));

    const response = await callRoute(routes, '/network-connectors', 'POST', {
      name: NAME,
      ...SETTINGS,
      operatorRole: { type: 'existing', roleArn: TEST_ROLE_ARN },
    });

    expect(response.status).toBe(409);
  });

  it('should refuse a connector without a security group', async () => {
    const response = await callRoute(routes, '/network-connectors', 'POST', {
      name: NAME,
      ...SETTINGS,
      securityGroupIds: [],
      operatorRole: { type: 'existing', roleArn: TEST_ROLE_ARN },
    });

    expect(response.status).toBe(400);
    expect(coreMock.commandCalls(CreateNetworkConnectorCommand)).toHaveLength(0);
  });

  it('should delete the connector', async () => {
    coreMock.on(DeleteNetworkConnectorCommand).resolves({ Arn: ARN, Name: NAME, Id: 'nc-1' });

    const response = await callRoute(routes, `/network-connectors/${NAME}`, 'DELETE');

    expect(response.status).toBe(204);
    expect(coreMock.commandCalls(DeleteNetworkConnectorCommand)[0]?.args[0].input).toEqual({
      Identifier: NAME,
    });
  });
});
