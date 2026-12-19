import {
  CloudWatchLogsClient,
  DeleteSyslogConfigurationCommand,
  DescribeLogGroupsCommand,
  ListSyslogConfigurationsCommand,
  PutBearerTokenAuthenticationCommand,
  PutSyslogConfigurationCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { DescribeVpcEndpointsCommand, EC2Client } from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createIngestionService } from './ingestion-service.js';
import { GROUP_ARN, GROUP_NAME, createTestClients, describedGroup } from './test-clients.js';

const ENDPOINT_ID = 'vpce-0123456789abcdef0';
const logsMock = mockClient(CloudWatchLogsClient);
const ec2Mock = mockClient(EC2Client);
const service = createIngestionService(createTestClients());

describe('ingestion service', () => {
  beforeEach(() => {
    logsMock.reset();
    ec2Mock.reset();
    logsMock.on(DescribeLogGroupsCommand).resolves({ logGroups: [describedGroup()] });
  });

  it('should turn bearer token authentication on for an existing group', async () => {
    // Act
    await service.setBearerTokenAuthentication(GROUP_NAME, true);

    // Assert
    expect(logsMock.commandCalls(PutBearerTokenAuthenticationCommand)[0]?.args[0].input).toEqual({
      logGroupIdentifier: GROUP_NAME,
      bearerTokenAuthenticationEnabled: true,
    });
  });

  it('should answer 404 for a missing group before changing anything', async () => {
    // Arrange
    logsMock.on(DescribeLogGroupsCommand).resolves({ logGroups: [] });

    // Act
    const result = service.setBearerTokenAuthentication('/missing', true);

    // Assert
    await expect(result).rejects.toMatchObject({ $metadata: { httpStatusCode: 404 } });
    expect(logsMock.commandCalls(PutBearerTokenAuthenticationCommand)).toHaveLength(0);
  });

  it('should list the group’s syslog endpoints by its ARN', async () => {
    // Arrange
    logsMock.on(ListSyslogConfigurationsCommand).resolves({
      syslogConfigurations: [
        { logGroupArn: GROUP_ARN, sourceType: 'VPCE', vpcEndpointId: ENDPOINT_ID, createdAt: 0 },
      ],
    });

    // Act
    const configurations = await service.listSyslogConfigurations(GROUP_NAME);

    // Assert
    expect(logsMock.commandCalls(ListSyslogConfigurationsCommand)[0]?.args[0].input).toEqual({
      logGroupIdentifier: GROUP_ARN,
    });
    expect(configurations).toEqual([
      { vpcEndpointId: ENDPOINT_ID, sourceType: 'VPCE', createdAt: '1970-01-01T00:00:00.000Z' },
    ]);
  });

  it('should add an endpoint and refuse to remove one the group does not use', async () => {
    // Arrange
    logsMock.on(ListSyslogConfigurationsCommand).resolves({ syslogConfigurations: [] });

    // Act
    await service.addSyslogConfiguration(GROUP_NAME, ENDPOINT_ID);
    const removal = service.removeSyslogConfiguration(GROUP_NAME, ENDPOINT_ID);

    // Assert
    expect(logsMock.commandCalls(PutSyslogConfigurationCommand)[0]?.args[0].input).toEqual({
      logGroupIdentifier: GROUP_NAME,
      vpcEndpointId: ENDPOINT_ID,
    });
    await expect(removal).rejects.toMatchObject({ $metadata: { httpStatusCode: 404 } });
    expect(logsMock.commandCalls(DeleteSyslogConfigurationCommand)).toHaveLength(0);
  });

  it('should list VPC endpoints with their Name tag', async () => {
    // Arrange
    ec2Mock.on(DescribeVpcEndpointsCommand).resolves({
      VpcEndpoints: [
        {
          VpcEndpointId: ENDPOINT_ID,
          ServiceName: 'com.amazonaws.us-east-1.logs',
          VpcEndpointType: 'Interface',
          VpcId: 'vpc-1',
          State: 'Available',
          Tags: [{ Key: 'Name', Value: 'logs endpoint' }],
        },
      ],
    });

    // Act
    const endpoints = await service.listVpcEndpoints();

    // Assert
    expect(endpoints).toEqual([
      {
        id: ENDPOINT_ID,
        name: 'logs endpoint',
        serviceName: 'com.amazonaws.us-east-1.logs',
        type: 'Interface',
        vpcId: 'vpc-1',
        state: 'Available',
      },
    ]);
  });
});
