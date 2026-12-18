import {
  CreateFunctionCommand,
  GetFunctionConfigurationCommand,
  GetFunctionUrlConfigCommand,
  DeleteFunctionCommand,
  ListFunctionsCommand,
  ResourceConflictException,
  LambdaClient,
  UpdateFunctionConfigurationCommand,
} from '@aws-sdk/client-lambda';
import {
  AttachRolePolicyCommand,
  CreatePolicyCommand,
  CreateRoleCommand,
  DeletePolicyCommand,
  DeleteRoleCommand,
  DetachRolePolicyCommand,
  IAMClient,
  ListRolePoliciesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { unzipSync } from 'fflate';
import { createFunction } from './create-function.js';
import {
  deleteFunction,
  getFunction,
  listFunctions,
  updateConfiguration,
} from './functions-service.js';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  lambdaNotFound,
  TEST_ACCOUNT_ID as ACCOUNT_ID,
  TEST_FUNCTION_NAME as FUNCTION_NAME,
  TEST_REGION as REGION,
  TEST_ROLE_ARN as ROLE_ARN,
  createTestLambdaContext,
} from '../lambda-test-context.js';

const lambdaMock = mockClient(LambdaClient);
const iamMock = mockClient(IAMClient);

const POLICY_ARN = `arn:aws:iam::${ACCOUNT_ID}:policy/service-role/AWSLambdaBasicExecutionRole-1`;

function zippedFileNames(zip: Uint8Array | undefined): string[] {
  return Object.keys(unzipSync(zip ?? new Uint8Array()));
}

const context = createTestLambdaContext();

beforeEach(() => {
  lambdaMock.reset();
  iamMock.reset();
});

describe('listFunctions', () => {
  it('should follow NextMarker across pages', async () => {
    // Arrange
    lambdaMock
      .on(ListFunctionsCommand)
      .resolvesOnce({ Functions: [activeConfiguration()], NextMarker: 'next' })
      .resolvesOnce({ Functions: [activeConfiguration({ FunctionName: 'second' })] });

    // Act
    const functions = await listFunctions(context);

    // Assert
    expect(functions.map((item) => item.functionName)).toEqual([FUNCTION_NAME, 'second']);
    expect(functions[0]?.lastModified).toBe('2026-11-14T17:12:16.268Z');
  });
});

describe('createFunction', () => {
  function mockRoleCreation() {
    iamMock.on(CreateRoleCommand).callsFake((input: { RoleName: string }) => ({
      Role: { Arn: `arn:aws:iam::${ACCOUNT_ID}:role/service-role/${input.RoleName}` },
    }));
    iamMock.on(CreatePolicyCommand).resolves({ Policy: { Arn: POLICY_ARN } });
    iamMock.on(AttachRolePolicyCommand).resolves({});
  }

  it('should create a role with basic Lambda permissions and Node.js starter code', async () => {
    // Arrange
    mockRoleCreation();
    lambdaMock
      .on(GetFunctionConfigurationCommand)
      .rejectsOnce(lambdaNotFound())
      .resolvesOnce(activeConfiguration({ State: 'Pending' }))
      .resolves(activeConfiguration());
    lambdaMock.on(CreateFunctionCommand).resolves({});
    lambdaMock.on(GetFunctionUrlConfigCommand).rejects(lambdaNotFound('No URL'));

    // Act
    const created = await createFunction(context, {
      functionName: FUNCTION_NAME,
      runtime: 'nodejs22.x',
      architecture: 'arm64',
      executionRole: { type: 'create' },
    });

    // Assert
    const roleInput = iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input;
    expect(roleInput?.RoleName).toMatch(/^my-function-role-[a-z0-9]{8}$/);
    expect(roleInput?.Path).toBe('/service-role/');
    expect(JSON.parse(roleInput?.AssumeRolePolicyDocument ?? '{}').Statement[0].Principal).toEqual({
      Service: 'lambda.amazonaws.com',
    });
    const policy = JSON.parse(
      iamMock.commandCalls(CreatePolicyCommand)[0]?.args[0].input.PolicyDocument ?? '{}',
    );
    expect(policy.Statement[1].Action).toEqual(['logs:CreateLogStream', 'logs:PutLogEvents']);
    expect(policy.Statement[1].Resource).toEqual([
      `arn:aws:logs:${REGION}:${ACCOUNT_ID}:log-group:/aws/lambda/${FUNCTION_NAME}:*`,
    ]);
    const functionInput = lambdaMock.commandCalls(CreateFunctionCommand)[0]?.args[0].input;
    expect(functionInput?.Handler).toBe('index.handler');
    expect(functionInput?.Architectures).toEqual(['arm64']);
    expect(functionInput?.Role).toContain(roleInput?.RoleName);
    expect(zippedFileNames(functionInput?.Code?.ZipFile)).toEqual(['index.mjs']);
    expect(created.state).toBe('Active');
    expect(created.functionUrl).toBeNull();
  });

  it('should use the existing role and Python starter code without calling IAM', async () => {
    // Arrange
    lambdaMock
      .on(GetFunctionConfigurationCommand)
      .rejectsOnce(lambdaNotFound())
      .resolves(activeConfiguration({ Runtime: 'python3.13' }));
    lambdaMock.on(CreateFunctionCommand).resolves({});
    lambdaMock.on(GetFunctionUrlConfigCommand).rejects(lambdaNotFound());

    // Act
    await createFunction(context, {
      functionName: FUNCTION_NAME,
      runtime: 'python3.13',
      architecture: 'x86_64',
      executionRole: { type: 'existing', roleArn: ROLE_ARN },
    });

    // Assert
    const functionInput = lambdaMock.commandCalls(CreateFunctionCommand)[0]?.args[0].input;
    expect(functionInput?.Role).toBe(ROLE_ARN);
    expect(functionInput?.Handler).toBe('lambda_function.lambda_handler');
    expect(zippedFileNames(functionInput?.Code?.ZipFile)).toEqual(['lambda_function.py']);
    expect(iamMock.calls()).toHaveLength(0);
  });

  it('should refuse a taken name before creating a role', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());

    // Act
    const creation = createFunction(context, {
      functionName: FUNCTION_NAME,
      runtime: 'nodejs22.x',
      architecture: 'x86_64',
      executionRole: { type: 'create' },
    });

    // Assert
    await expect(creation).rejects.toMatchObject({
      name: 'ResourceConflictException',
      $metadata: { httpStatusCode: 409 },
    });
    expect(iamMock.calls()).toHaveLength(0);
  });

  it('should delete the new role and its policy when the function cannot be created', async () => {
    // Arrange
    mockRoleCreation();
    iamMock.on(DetachRolePolicyCommand).resolves({});
    iamMock.on(DeletePolicyCommand).resolves({});
    iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: [] });
    iamMock.on(DeleteRoleCommand).resolves({});
    lambdaMock.on(GetFunctionConfigurationCommand).rejects(lambdaNotFound());
    lambdaMock
      .on(CreateFunctionCommand)
      .rejects(new ResourceConflictException({ message: 'Function already exist', $metadata: {} }));

    // Act
    const creation = createFunction(context, {
      functionName: FUNCTION_NAME,
      runtime: 'nodejs22.x',
      architecture: 'x86_64',
      executionRole: { type: 'create' },
    });

    // Assert
    await expect(creation).rejects.toThrow('Function already exist');
    expect(iamMock.commandCalls(DeletePolicyCommand)[0]?.args[0].input.PolicyArn).toBe(POLICY_ARN);
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(1);
  });
});

describe('deleteFunction', () => {
  it('should wait while a durable function is still being deleted', async () => {
    // Arrange
    lambdaMock.on(DeleteFunctionCommand).resolves({ $metadata: { httpStatusCode: 202 } });
    lambdaMock
      .on(GetFunctionConfigurationCommand)
      .resolvesOnce(activeConfiguration({ State: 'Deleting' }))
      .rejects(lambdaNotFound());

    // Act
    await deleteFunction(context, FUNCTION_NAME);

    // Assert
    expect(lambdaMock.commandCalls(GetFunctionConfigurationCommand)).toHaveLength(2);
  });

  it('should not look the function up again after a finished delete', async () => {
    // Arrange
    lambdaMock.on(DeleteFunctionCommand).resolves({ $metadata: { httpStatusCode: 204 } });

    // Act
    await deleteFunction(context, FUNCTION_NAME);

    // Assert
    expect(lambdaMock.commandCalls(GetFunctionConfigurationCommand)).toHaveLength(0);
  });
});

describe('updateConfiguration', () => {
  const VPC = { subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] };

  beforeEach(() => {
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    lambdaMock.on(GetFunctionUrlConfigCommand).rejects(lambdaNotFound());
  });

  it('should let the execution role manage network interfaces before joining a VPC', async () => {
    // Act
    await updateConfiguration(context, FUNCTION_NAME, { vpc: VPC });

    // Assert
    const [grant] = iamMock.commandCalls(PutRolePolicyCommand);
    expect(grant?.args[0].input.PolicyName).toMatch(/^LambdaVpcAccess-/);
    expect(grant?.args[0].input.PolicyDocument).toContain('ec2:CreateNetworkInterface');
    const [update] = lambdaMock.commandCalls(UpdateFunctionConfigurationCommand);
    expect(update && grant?.calledBefore(update)).toBe(true);
  });

  it('should leave the role alone when the function leaves its VPC', async () => {
    // Act
    await updateConfiguration(context, FUNCTION_NAME, { vpc: null });

    // Assert
    expect(iamMock.commandCalls(PutRolePolicyCommand)).toHaveLength(0);
    expect(lambdaMock.commandCalls(UpdateFunctionConfigurationCommand)).toHaveLength(1);
  });
});

describe('getFunction', () => {
  it('should include the function URL when there is one', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    lambdaMock
      .on(GetFunctionUrlConfigCommand)
      .resolves({ FunctionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/' });

    // Act
    const detail = await getFunction(context, FUNCTION_NAME);

    // Assert
    expect(detail.functionUrl).toBe('https://127.0.0.1:9297/_aws/lambda-url/abc/');
    expect(detail.logGroup).toBe(`/aws/lambda/${FUNCTION_NAME}`);
  });

  it('should not look up a URL for a published version', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration({ Version: '1' }));

    // Act
    const detail = await getFunction(context, FUNCTION_NAME, '1');

    // Assert
    expect(detail.version).toBe('1');
    expect(lambdaMock.commandCalls(GetFunctionUrlConfigCommand)).toHaveLength(0);
  });
});
