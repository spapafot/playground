import {
  GetFunctionConfigurationCommand,
  GetFunctionUrlConfigCommand,
  LambdaClient,
  UpdateFunctionConfigurationCommand,
} from '@aws-sdk/client-lambda';
import { IAMClient, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  lambdaNotFound,
  TEST_FUNCTION_NAME,
  withApiErrors,
} from '../lambda-test-context.js';
import { createFunctionsRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
// Joining a VPC first lets the execution role manage network interfaces
const iamMock = mockClient(IAMClient);
const PATH = `/functions/${TEST_FUNCTION_NAME}`;
const ACCESS_POINT_ARN =
  'arn:aws:elasticfilesystem:us-east-1:000000000000:access-point/fsap-0a1b2c3d4e5f60718';
const routes = withApiErrors(createFunctionsRoutes(createTestLambdaContext()));

beforeEach(() => {
  lambdaMock.reset();
  iamMock.reset();
  iamMock.on(PutRolePolicyCommand).resolves({});
  lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
  lambdaMock.on(GetFunctionUrlConfigCommand).rejects(lambdaNotFound());
  lambdaMock.on(UpdateFunctionConfigurationCommand).resolves({});
});

async function saveSettings(settings: Record<string, unknown>) {
  const response = await callRoute(routes, `${PATH}/configuration`, 'PATCH', settings);
  const calls = lambdaMock.commandCalls(UpdateFunctionConfigurationCommand);
  return { status: response.status, input: calls[0]?.args[0].input };
}

describe('PATCH /functions/:name/configuration', () => {
  it.each([
    [
      'a VPC',
      { vpc: { subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] } },
      { VpcConfig: { SubnetIds: ['subnet-1'], SecurityGroupIds: ['sg-1'] } },
    ],
    ['no VPC', { vpc: null }, { VpcConfig: { SubnetIds: [], SecurityGroupIds: [] } }],
    ['no customer managed key', { kmsKeyArn: null }, { KMSKeyArn: '' }],
    [
      'a file system',
      { fileSystem: { arn: ACCESS_POINT_ARN, localMountPath: '/mnt/data' } },
      { FileSystemConfigs: [{ Arn: ACCESS_POINT_ARN, LocalMountPath: '/mnt/data' }] },
    ],
    ['no file system', { fileSystem: null }, { FileSystemConfigs: [] }],
    [
      'JSON logs with levels',
      {
        logging: {
          logFormat: 'JSON',
          applicationLogLevel: 'WARN',
          systemLogLevel: 'INFO',
          logGroup: '/apps/orders',
        },
      },
      {
        LoggingConfig: {
          LogFormat: 'JSON',
          ApplicationLogLevel: 'WARN',
          SystemLogLevel: 'INFO',
          LogGroup: '/apps/orders',
        },
      },
    ],
    ['tracing', { tracingMode: 'Active' }, { TracingConfig: { Mode: 'Active' } }],
    ['SnapStart', { snapStart: 'None' }, { SnapStart: { ApplyOn: 'None' } }],
    [
      'durable execution',
      { durable: { executionTimeout: 60, retentionPeriodInDays: 3 } },
      { DurableConfig: { ExecutionTimeout: 60, RetentionPeriodInDays: 3 } },
    ],
  ])('should send %s', async (_case, settings, expected) => {
    const { status, input } = await saveSettings(settings);

    expect(status).toBe(200);
    expect(input).toMatchObject({ FunctionName: TEST_FUNCTION_NAME, ...expected });
  });

  it('should leave settings that were not given undefined', async () => {
    const { input } = await saveSettings({ timeout: 10 });

    expect(input?.VpcConfig).toBeUndefined();
    expect(input?.KMSKeyArn).toBeUndefined();
    expect(input?.LoggingConfig).toBeUndefined();
  });

  it.each([
    [
      'log levels with text logs',
      { logging: { logFormat: 'Text', systemLogLevel: 'INFO', logGroup: 'a' } },
    ],
    ['a VPC without subnets', { vpc: { subnetIds: [], securityGroupIds: ['sg-1'] } }],
    [
      'a mount path outside /mnt',
      { fileSystem: { arn: ACCESS_POINT_ARN, localMountPath: '/data' } },
    ],
    ['an S3 file system', { fileSystem: { arn: 'arn:aws:s3files:::x', localMountPath: '/mnt/a' } }],
  ])('should refuse %s', async (_case, settings) => {
    const { status, input } = await saveSettings(settings);

    expect(status).toBe(400);
    expect(input).toBeUndefined();
  });
});

describe('GET /functions/:name', () => {
  it('should read the advanced settings and treat an emptied VPC as none', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(
      activeConfiguration({
        VpcConfig: { VpcId: '', SubnetIds: [], SecurityGroupIds: [] },
        KMSKeyArn: '',
        LoggingConfig: { LogFormat: 'JSON', ApplicationLogLevel: 'INFO', LogGroup: '/a' },
        TracingConfig: { Mode: 'Active' },
        Layers: [{ Arn: 'arn:aws:lambda:us-east-1:000000000000:layer:utils:1', CodeSize: 10 }],
        DurableConfig: { ExecutionTimeout: 60, RetentionPeriodInDays: 3 },
        TenancyConfig: { TenantIsolationMode: 'PER_TENANT' },
      }),
    );

    // Act
    const response = await callRoute(routes, PATH);

    // Assert
    expect(response.body?.function).toMatchObject({
      vpc: null,
      kmsKeyArn: null,
      logFormat: 'JSON',
      applicationLogLevel: 'INFO',
      systemLogLevel: null,
      tracingMode: 'Active',
      layers: [{ arn: 'arn:aws:lambda:us-east-1:000000000000:layer:utils:1', codeSize: 10 }],
      fileSystems: [],
      durable: { executionTimeout: 60, retentionPeriodInDays: 3 },
      tenantIsolationMode: 'PER_TENANT',
      capacityProviderArn: null,
    });
  });
});
