import {
  CloudWatchLogsClient,
  DescribeLogGroupsCommand,
  DescribeSubscriptionFiltersCommand,
  PutSubscriptionFilterCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import {
  AddPermissionCommand,
  LambdaClient,
  RemovePermissionCommand,
} from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  SUBSCRIPTION_ROLE_DESCRIPTION,
  createSubscriptionFiltersService,
  destinationTypeOf,
} from './subscription-filters-service.js';
import {
  GROUP_ARN,
  GROUP_NAME,
  createTestClients,
  describedGroup,
  sdkError,
} from './test-clients.js';

const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:shipper';
const STREAM_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-cw-logs-role';

const logsMock = mockClient(CloudWatchLogsClient);
const lambdaMock = mockClient(LambdaClient);
const iamMock = mockClient(IAMClient);
const service = createSubscriptionFiltersService(createTestClients());

function savedFilter(destinationArn: string) {
  return { filterName: 'ship', logGroupName: GROUP_NAME, filterPattern: '', destinationArn };
}

describe('subscription filters service', () => {
  beforeEach(() => {
    logsMock.reset();
    lambdaMock.reset();
    iamMock.reset();
    logsMock.on(DescribeLogGroupsCommand).resolves({ logGroups: [describedGroup()] });
  });

  it('should name the destination type from the ARN', () => {
    expect(destinationTypeOf(FUNCTION_ARN)).toBe('Lambda');
    expect(destinationTypeOf(STREAM_ARN)).toBe('Kinesis');
    expect(destinationTypeOf('arn:aws:firehose:us-east-1:000000000000:deliverystream/x')).toBe(
      'Firehose',
    );
    expect(destinationTypeOf('arn:aws:logs:us-east-1:000000000000:destination:d')).toBe('Other');
  });

  it('should let CloudWatch Logs invoke the function before it saves the filter', async () => {
    // Arrange
    logsMock
      .on(DescribeSubscriptionFiltersCommand)
      .resolvesOnce({ subscriptionFilters: [] })
      .resolves({ subscriptionFilters: [savedFilter(FUNCTION_ARN)] });
    lambdaMock.on(AddPermissionCommand).resolves({});
    logsMock.on(PutSubscriptionFilterCommand).resolves({});

    // Act
    const filter = await service.createSubscriptionFilter(GROUP_NAME, {
      name: 'ship',
      filterPattern: '',
      destination: { type: 'lambda', functionArn: FUNCTION_ARN },
    });

    // Assert
    expect(filter.destinationType).toBe('Lambda');
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
      FunctionName: FUNCTION_ARN,
      Principal: 'logs.amazonaws.com',
      SourceArn: `${GROUP_ARN}:*`,
    });
  });

  it('should remove the permission it added when the filter is refused', async () => {
    // Arrange
    logsMock.on(DescribeSubscriptionFiltersCommand).resolves({ subscriptionFilters: [] });
    lambdaMock.on(AddPermissionCommand).resolves({});
    lambdaMock.on(RemovePermissionCommand).resolves({});
    logsMock.on(PutSubscriptionFilterCommand).rejects(sdkError('InvalidParameterException'));

    // Act
    const creating = service.createSubscriptionFilter(GROUP_NAME, {
      name: 'ship',
      filterPattern: '{ $.level = ',
      destination: { type: 'lambda', functionArn: FUNCTION_ARN },
    });

    // Assert
    await expect(creating).rejects.toThrow('InvalidParameterException');
    expect(lambdaMock.commandCalls(RemovePermissionCommand)).toHaveLength(1);
  });

  it('should delete the role it made when the filter is refused', async () => {
    // Arrange
    logsMock.on(DescribeSubscriptionFiltersCommand).resolves({ subscriptionFilters: [] });
    iamMock.on(CreateRoleCommand).resolves({
      Role: {
        RoleName: 'lc-cw-logs-role',
        Arn: ROLE_ARN,
        Path: '/',
        RoleId: 'id',
        CreateDate: new Date(),
      },
    });
    iamMock.on(PutRolePolicyCommand).resolves({});
    iamMock.on(GetRoleCommand).resolves({
      Role: {
        RoleName: 'lc-cw-logs-role',
        Arn: ROLE_ARN,
        Path: '/',
        RoleId: 'id',
        CreateDate: new Date(),
        Description: SUBSCRIPTION_ROLE_DESCRIPTION,
      },
    });
    iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: [] });
    iamMock.on(DeleteRoleCommand).resolves({});
    logsMock.on(PutSubscriptionFilterCommand).rejects(sdkError('InvalidParameterException'));

    // Act
    const creating = service.createSubscriptionFilter(GROUP_NAME, {
      name: 'ship',
      filterPattern: '',
      destination: {
        type: 'kinesis',
        streamArn: STREAM_ARN,
        role: { newRoleName: 'lc-cw-logs-role' },
      },
    });

    // Assert
    await expect(creating).rejects.toThrow();
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input.RoleName).toBe(
      'lc-cw-logs-role',
    );
  });

  it('should keep a role whose name was already taken', async () => {
    // Arrange
    logsMock.on(DescribeSubscriptionFiltersCommand).resolves({ subscriptionFilters: [] });
    iamMock.on(CreateRoleCommand).rejects(sdkError('EntityAlreadyExistsException'));

    // Act
    const creating = service.createSubscriptionFilter(GROUP_NAME, {
      name: 'ship',
      filterPattern: '',
      destination: { type: 'kinesis', streamArn: STREAM_ARN, role: { newRoleName: 'taken' } },
    });

    // Assert
    await expect(creating).rejects.toThrow('EntityAlreadyExistsException');
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(0);
    expect(logsMock.commandCalls(PutSubscriptionFilterCommand)).toHaveLength(0);
  });

  it('should refuse a create whose name is taken', async () => {
    logsMock
      .on(DescribeSubscriptionFiltersCommand)
      .resolves({ subscriptionFilters: [savedFilter(FUNCTION_ARN)] });

    const creating = service.createSubscriptionFilter(GROUP_NAME, {
      name: 'ship',
      filterPattern: '',
      destination: { type: 'kinesis', streamArn: STREAM_ARN, role: { roleArn: ROLE_ARN } },
    });

    await expect(creating).rejects.toMatchObject({ $metadata: { httpStatusCode: 409 } });
  });
  it('should replace an existing filter in place when it is edited', async () => {
    // Arrange
    logsMock
      .on(DescribeSubscriptionFiltersCommand)
      .resolves({ subscriptionFilters: [savedFilter(STREAM_ARN)] });

    // Act
    const filter = await service.updateSubscriptionFilter(GROUP_NAME, 'ship', {
      filterPattern: 'ERROR',
      destination: { type: 'kinesis', streamArn: STREAM_ARN, role: { roleArn: ROLE_ARN } },
      distribution: 'Random',
    });

    // Assert
    expect(logsMock.commandCalls(PutSubscriptionFilterCommand)[0]?.args[0].input).toMatchObject({
      logGroupName: GROUP_NAME,
      filterName: 'ship',
      filterPattern: 'ERROR',
      destinationArn: STREAM_ARN,
      roleArn: ROLE_ARN,
      distribution: 'Random',
    });
    expect(filter.name).toBe('ship');
  });

  it('should answer 404 when the edited filter does not exist', async () => {
    // Arrange
    logsMock.on(DescribeSubscriptionFiltersCommand).resolves({ subscriptionFilters: [] });

    // Act
    const updating = service.updateSubscriptionFilter(GROUP_NAME, 'ship', {
      filterPattern: '',
      destination: { type: 'lambda', functionArn: FUNCTION_ARN },
    });

    // Assert
    await expect(updating).rejects.toMatchObject({ $metadata: { httpStatusCode: 404 } });
    expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
    expect(logsMock.commandCalls(PutSubscriptionFilterCommand)).toHaveLength(0);
  });
});
