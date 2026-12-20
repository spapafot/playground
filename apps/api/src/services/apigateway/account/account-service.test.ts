import {
  APIGatewayClient,
  GetAccountCommand,
  UpdateAccountCommand,
} from '@aws-sdk/client-api-gateway';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import { createAccountService, LOGS_ROLE_DESCRIPTION } from './account-service.js';
import { createAccountRoutes } from './routes.js';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/apigateway-logs';
const apiGatewayMock = mockClient(APIGatewayClient);
const iamMock = mockClient(IAMClient);
const service = createAccountService(createTestApigatewayContext());

beforeEach(() => {
  apiGatewayMock.reset();
  iamMock.reset();
});

function roleSent() {
  return apiGatewayMock.commandCalls(UpdateAccountCommand)[0]?.args[0].input.patchOperations;
}

describe('API Gateway account settings', () => {
  it('should answer the throttling limits and the CloudWatch Logs role', async () => {
    // Arrange
    apiGatewayMock.on(GetAccountCommand).resolves({
      throttleSettings: { burstLimit: 5000, rateLimit: 10000 },
      cloudwatchRoleArn: ROLE_ARN,
      features: ['UsagePlans'],
      apiKeyVersion: '4',
    });

    // Act
    const account = await service.getAccount();

    // Assert
    expect(account).toEqual({
      throttling: { burstLimit: 5000, rateLimit: 10000 },
      cloudwatchRoleArn: ROLE_ARN,
      features: ['UsagePlans'],
      apiKeyVersion: '4',
    });
  });

  it('should answer null when no CloudWatch Logs role is set', async () => {
    // Arrange
    apiGatewayMock.on(GetAccountCommand).resolves({ throttleSettings: {} });

    // Act
    const account = await service.getAccount();

    // Assert
    expect(account.cloudwatchRoleArn).toBeNull();
    expect(account.throttling).toEqual({ burstLimit: null, rateLimit: null });
  });

  it('should send an empty value to remove the role', async () => {
    // Arrange
    apiGatewayMock.on(UpdateAccountCommand).resolves({});

    // Act
    await service.updateCloudWatchRole({ mode: 'none' });

    // Assert
    expect(roleSent()).toEqual([{ op: 'replace', path: '/cloudwatchRoleArn', value: '' }]);
  });

  it('should make a role API Gateway can assume and set it', async () => {
    // Arrange
    iamMock.on(CreateRoleCommand).resolves({ Role: { RoleName: 'logs', Arn: ROLE_ARN } as never });
    iamMock.on(PutRolePolicyCommand).resolves({});
    apiGatewayMock.on(UpdateAccountCommand).resolves({ cloudwatchRoleArn: ROLE_ARN });

    // Act
    const account = await service.updateCloudWatchRole({ mode: 'new', roleName: 'logs' });

    // Assert
    const trust = JSON.parse(
      iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input.AssumeRolePolicyDocument ?? '{}',
    ) as { Statement: { Principal: { Service: string } }[] };
    expect(trust.Statement[0]?.Principal.Service).toBe('apigateway.amazonaws.com');
    expect(roleSent()).toEqual([{ op: 'replace', path: '/cloudwatchRoleArn', value: ROLE_ARN }]);
    expect(account.cloudwatchRoleArn).toBe(ROLE_ARN);
  });

  it('should delete the new role when API Gateway refuses it', async () => {
    // Arrange
    iamMock.on(CreateRoleCommand).resolves({ Role: { RoleName: 'logs', Arn: ROLE_ARN } as never });
    iamMock.on(PutRolePolicyCommand).resolves({});
    iamMock
      .on(GetRoleCommand)
      .resolves({ Role: { RoleName: 'logs', Description: LOGS_ROLE_DESCRIPTION } as never });
    iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: ['PushToCloudWatchLogs'] });
    iamMock.on(DeleteRolePolicyCommand).resolves({});
    iamMock.on(DeleteRoleCommand).resolves({});
    apiGatewayMock
      .on(UpdateAccountCommand)
      .rejects(Object.assign(new Error('Refused'), { name: 'BadRequestException' }));

    // Act
    const saving = service.updateCloudWatchRole({ mode: 'new', roleName: 'logs' });

    // Assert
    await expect(saving).rejects.toThrow('Refused');
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
      RoleName: 'logs',
    });
  });

  it('should refuse a value that is not an IAM role ARN', async () => {
    // Arrange
    const routes = createAccountRoutes(service);

    // Act
    const response = await routes.request('/account/cloudwatch-role', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'existing',
        roleArn: 'arn:aws:iam::000000000000:user/someone',
      }),
    });

    // Assert
    expect(response.status).toBe(400);
    expect(apiGatewayMock.commandCalls(UpdateAccountCommand)).toHaveLength(0);
  });
});
