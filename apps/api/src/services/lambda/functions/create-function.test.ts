import {
  AttachRolePolicyCommand,
  CreatePolicyCommand,
  CreateRoleCommand,
  DeletePolicyCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  DetachRolePolicyCommand,
  IAMClient,
  ListRolePoliciesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import {
  AddPermissionCommand,
  GetPolicyCommand,
  CreateFunctionCommand,
  CreateFunctionUrlConfigCommand,
  GetFunctionConfigurationCommand,
  GetFunctionUrlConfigCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { strFromU8, unzipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiError } from '../lambda-common.js';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  lambdaNotFound,
  TEST_ACCOUNT_ID,
  TEST_FUNCTION_NAME,
  TEST_REGION,
  TEST_ROLE_ARN,
  withApiErrors,
} from '../lambda-test-context.js';
import { createFunctionsRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const iamMock = mockClient(IAMClient);
const routes = withApiErrors(createFunctionsRoutes(createTestLambdaContext()));

const ARN_PREFIX = `arn:aws:lambda:${TEST_REGION}:${TEST_ACCOUNT_ID}`;
const CAPACITY_PROVIDER_ARN = `${ARN_PREFIX}:capacity-provider:my-provider`;
const SIGNING_ARN = `${ARN_PREFIX}:code-signing-config:csc-1`;
const KEY_ARN = `arn:aws:kms:${TEST_REGION}:${TEST_ACCOUNT_ID}:key/1234`;
const MANAGED_INSTANCES_MEMORY_MB = 2048;
const VPC = { subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] };
const DURABLE = { executionTimeout: 3600, retentionPeriodInDays: 14 };
const EXISTING_ROLE = { type: 'existing', roleArn: TEST_ROLE_ARN };

function createFunction(settings: Record<string, unknown>) {
  return callRoute(routes, '/functions', 'POST', {
    functionName: TEST_FUNCTION_NAME,
    runtime: 'nodejs22.x',
    architecture: 'x86_64',
    executionRole: EXISTING_ROLE,
    ...settings,
  });
}

function createInput() {
  return lambdaMock.commandCalls(CreateFunctionCommand)[0]?.args[0].input;
}

function deployedFile(path: string): string {
  const files = unzipSync(createInput()?.Code?.ZipFile ?? new Uint8Array());
  return strFromU8(files[path] ?? new Uint8Array());
}

function grantedPolicyNames(): (string | undefined)[] {
  return iamMock.commandCalls(PutRolePolicyCommand).map((call) => call.args[0].input.PolicyName);
}

beforeEach(() => {
  lambdaMock.reset();
  iamMock.reset();
  lambdaMock
    .on(GetFunctionConfigurationCommand)
    .rejectsOnce(lambdaNotFound())
    .resolves(activeConfiguration());
  lambdaMock.on(CreateFunctionCommand).resolves({});
  lambdaMock.on(GetFunctionUrlConfigCommand).rejects(lambdaNotFound());
  iamMock.on(CreateRoleCommand).callsFake((input: { RoleName: string }) => ({
    Role: { Arn: `arn:aws:iam::${TEST_ACCOUNT_ID}:role/service-role/${input.RoleName}` },
  }));
  iamMock.on(CreatePolicyCommand).resolves({ Policy: { Arn: 'arn:aws:iam::0:policy/basic' } });
  iamMock.on(AttachRolePolicyCommand).resolves({});
  iamMock.on(PutRolePolicyCommand).resolves({});
});

describe('creating a function with settings', () => {
  it('should send the tags, VPC, code signing and package key with the function', async () => {
    // Act
    const response = await createFunction({
      tags: { team: 'web' },
      vpc: VPC,
      codeSigningConfigArn: SIGNING_ARN,
      sourceKmsKeyArn: KEY_ARN,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(createInput()).toMatchObject({
      Tags: { team: 'web' },
      VpcConfig: { SubnetIds: ['subnet-1'], SecurityGroupIds: ['sg-1'] },
      CodeSigningConfigArn: SIGNING_ARN,
      Code: { SourceKMSKeyArn: KEY_ARN },
    });
  });

  it('should add the VPC permissions to a new role before the function is created', async () => {
    // Act
    await createFunction({ executionRole: { type: 'create' }, vpc: VPC });

    // Assert
    expect(grantedPolicyNames()).toEqual([expect.stringMatching(/^LambdaVpcAccess-/)]);
    expect(createInput()?.Role).toContain(`role/service-role/${TEST_FUNCTION_NAME}-role-`);
  });

  it('should leave the permissions of an existing role alone', async () => {
    await createFunction({ vpc: VPC });

    expect(iamMock.calls()).toHaveLength(0);
  });

  it('should delete a new role with its added policies when the function is refused', async () => {
    // Arrange
    lambdaMock
      .on(CreateFunctionCommand)
      .rejects(apiError('ResourceConflictException', 409, 'Refused'));
    iamMock.on(DetachRolePolicyCommand).resolves({});
    iamMock.on(DeletePolicyCommand).resolves({});
    iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: ['LambdaVpcAccess-1'] });
    iamMock.on(DeleteRolePolicyCommand).resolves({});
    iamMock.on(DeleteRoleCommand).resolves({});

    // Act
    const response = await createFunction({ executionRole: { type: 'create' }, vpc: VPC });

    // Assert
    expect(response.status).toBe(409);
    const deletedPolicy = iamMock.commandCalls(DeleteRolePolicyCommand)[0]?.args[0].input;
    expect(deletedPolicy?.PolicyName).toBe('LambdaVpcAccess-1');
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(1);
  });

  it('should create a public function URL with both statements it needs to run', async () => {
    // Arrange
    lambdaMock.on(CreateFunctionUrlConfigCommand).resolves({ AuthType: 'NONE' });
    lambdaMock
      .on(GetFunctionUrlConfigCommand)
      .rejectsOnce(lambdaNotFound())
      .resolves({ AuthType: 'NONE', FunctionUrl: 'https://abc.lambda-url.test/' });
    lambdaMock.on(GetPolicyCommand).rejects(lambdaNotFound('No policy'));
    lambdaMock.on(AddPermissionCommand).resolves({});

    // Act
    const response = await createFunction({
      functionUrl: { authType: 'NONE', invokeMode: 'BUFFERED' },
    });

    // Assert
    expect(response.status).toBe(201);
    const urlInput = lambdaMock.commandCalls(CreateFunctionUrlConfigCommand)[0]?.args[0].input;
    expect(urlInput).toMatchObject({ FunctionName: TEST_FUNCTION_NAME, AuthType: 'NONE' });
    // Without the second statement the URL refuses every request
    const statements = lambdaMock
      .commandCalls(AddPermissionCommand)
      .map((call) => call.args[0].input);
    expect(statements).toEqual([
      expect.objectContaining({
        StatementId: 'FunctionURLAllowPublicAccess',
        Action: 'lambda:InvokeFunctionUrl',
        Principal: '*',
        FunctionUrlAuthType: 'NONE',
      }),
      expect.objectContaining({
        StatementId: 'FunctionURLAllowInvokeAction',
        Action: 'lambda:InvokeFunction',
        Principal: '*',
        InvokedViaFunctionUrl: true,
      }),
    ]);
  });

  it('should start a durable function from the durable SDK and grant its calls', async () => {
    // Act
    await createFunction({
      runtime: 'python3.13',
      executionRole: { type: 'create' },
      durable: DURABLE,
    });

    // Assert
    expect(createInput()?.DurableConfig).toEqual({
      ExecutionTimeout: DURABLE.executionTimeout,
      RetentionPeriodInDays: DURABLE.retentionPeriodInDays,
    });
    expect(deployedFile('lambda_function.py')).toContain('@durable_execution');
    expect(grantedPolicyNames()).toEqual([expect.stringMatching(/^LambdaDurableExecution-/)]);
  });

  it('should isolate tenants', async () => {
    await createFunction({ isTenantIsolated: true });

    expect(createInput()?.TenancyConfig).toEqual({ TenantIsolationMode: 'PER_TENANT' });
  });

  it('should give a function on a capacity provider the memory it needs', async () => {
    // Act
    await createFunction({ capacityProviderArn: CAPACITY_PROVIDER_ARN });

    // Assert
    expect(createInput()).toMatchObject({
      MemorySize: MANAGED_INSTANCES_MEMORY_MB,
      CapacityProviderConfig: {
        LambdaManagedInstancesCapacityProviderConfig: {
          CapacityProviderArn: CAPACITY_PROVIDER_ARN,
        },
      },
    });
  });

  it.each([
    [
      'a function URL with tenant isolation',
      { isTenantIsolated: true, functionUrl: { authType: 'NONE' } },
    ],
    ['durable execution for Node.js', { durable: DURABLE }],
    ['a VPC next to a capacity provider', { vpc: VPC, capacityProviderArn: CAPACITY_PROVIDER_ARN }],
    ['an unknown blueprint', { blueprintId: 'no-such-blueprint' }],
  ])('should refuse %s', async (_case, settings) => {
    const response = await createFunction(settings);

    expect(response.status).toBe(400);
    expect(lambdaMock.commandCalls(CreateFunctionCommand)).toHaveLength(0);
  });
});

describe('blueprints', () => {
  it('should list the blueprints without the permissions they add', async () => {
    // Act
    const response = await callRoute(routes, '/blueprints');

    // Assert
    const blueprints = response.body?.['blueprints'] as Record<string, unknown>[];
    expect(blueprints.map((blueprint) => blueprint['id'])).toContain('process-sqs-messages');
    expect(blueprints[0]).not.toHaveProperty('grants');
    expect(blueprints[0]).toMatchObject({
      node: expect.stringContaining('export const handler'),
      python: expect.stringContaining('def lambda_handler'),
    });
  });

  it('should deploy the code of the blueprint and grant what it calls', async () => {
    // Act
    await createFunction({
      executionRole: { type: 'create' },
      blueprintId: 'http-microservice',
    });

    // Assert
    expect(deployedFile('index.mjs')).toContain('PutItemCommand');
    expect(grantedPolicyNames()).toEqual([expect.stringMatching(/^BlueprintTableAccess-/)]);
  });

  it('should deploy the Python version of the blueprint for a Python runtime', async () => {
    await createFunction({ runtime: 'python3.13', blueprintId: 'process-sns-message' });

    expect(createInput()?.Handler).toBe('lambda_function.lambda_handler');
    expect(deployedFile('lambda_function.py')).toContain("['Sns']['Message']");
  });
});
