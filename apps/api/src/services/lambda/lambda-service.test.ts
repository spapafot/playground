import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import {
  CloudWatchLogsClient,
  FilterLogEventsCommand,
  ResourceNotFoundException as LogsResourceNotFoundException,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  AttachRolePolicyCommand,
  CreatePolicyCommand,
  CreateRoleCommand,
  DeletePolicyCommand,
  DeleteRoleCommand,
  DetachRolePolicyCommand,
  IAMClient,
} from '@aws-sdk/client-iam';
import {
  AddPermissionCommand,
  CreateFunctionCommand,
  CreateFunctionUrlConfigCommand,
  type FunctionConfiguration,
  GetFunctionCommand,
  GetFunctionConfigurationCommand,
  GetFunctionUrlConfigCommand,
  GetPolicyCommand,
  InvokeCommand,
  LambdaClient,
  ListFunctionsCommand,
  ListVersionsByFunctionCommand,
  RemovePermissionCommand,
  ResourceConflictException,
  ResourceNotFoundException,
  UpdateEventSourceMappingCommand,
  UpdateFunctionCodeCommand,
} from '@aws-sdk/client-lambda';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createLambdaService,
  normalizeLambdaDate,
  toFunctionAlias,
  toPolicyStatements,
} from './lambda-service.js';

const REGION = 'us-east-1';
const ACCOUNT_ID = '000000000000';
const FUNCTION_NAME = 'my-function';
const FUNCTION_ARN = `arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:${FUNCTION_NAME}`;
const ROLE_ARN = `arn:aws:iam::${ACCOUNT_ID}:role/service-role/existing-role`;
const POLICY_ARN = `arn:aws:iam::${ACCOUNT_ID}:policy/service-role/AWSLambdaBasicExecutionRole-1`;
const CODE_LOCATION =
  'https://127.0.0.1:9297/awslambda-us-east-1-tasks/snapshots/x?X-Amz-Signature=y';
const REQUEST_ID = '7b189ecd-68c1-4923-96e7-9fbbf946453e';

const lambdaMock = mockClient(LambdaClient);
const iamMock = mockClient(IAMClient);
const logsMock = mockClient(CloudWatchLogsClient);
const downloadArchive = vi.fn<(location: string) => Promise<Uint8Array>>();

const service = createLambdaService({
  getLambdaClient: () => new LambdaClient({ region: REGION }),
  getIamClient: () => new IAMClient({ region: REGION }),
  getLogsClient: () => new CloudWatchLogsClient({ region: REGION }),
  getCloudWatchClient: () => new CloudWatchClient({ region: REGION }),
  downloadArchive,
  region: REGION,
  pollIntervalMs: 0,
});

function notFound(message = 'Function not found') {
  return new ResourceNotFoundException({ message, $metadata: {} });
}

function activeConfiguration(
  overrides: Partial<FunctionConfiguration> = {},
): FunctionConfiguration {
  return {
    FunctionName: FUNCTION_NAME,
    FunctionArn: FUNCTION_ARN,
    Runtime: 'nodejs22.x',
    Role: ROLE_ARN,
    Handler: 'index.handler',
    LastModified: '2026-11-14T17:12:16.268+0000',
    State: 'Active',
    LastUpdateStatus: 'Successful',
    Version: '$LATEST',
    ...overrides,
  };
}

function zippedFileNames(zip: Uint8Array | undefined): string[] {
  return Object.keys(unzipSync(zip ?? new Uint8Array()));
}

beforeEach(() => {
  lambdaMock.reset();
  iamMock.reset();
  logsMock.reset();
  downloadArchive.mockReset();
});

describe('normalizeLambdaDate', () => {
  it('should turn the Lambda "+0000" form into ISO 8601', () => {
    expect(normalizeLambdaDate('2026-11-14T17:12:16.268+0000')).toBe('2026-11-14T17:12:16.268Z');
  });

  it('should return null for a missing or invalid date', () => {
    expect(normalizeLambdaDate(undefined)).toBeNull();
    expect(normalizeLambdaDate('not a date')).toBeNull();
  });
});

describe('listFunctions', () => {
  it('should follow NextMarker across pages', async () => {
    // Arrange
    lambdaMock
      .on(ListFunctionsCommand)
      .resolvesOnce({ Functions: [activeConfiguration()], NextMarker: 'next' })
      .resolvesOnce({ Functions: [activeConfiguration({ FunctionName: 'second' })] });

    // Act
    const functions = await service.listFunctions();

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
      .rejectsOnce(notFound())
      .resolvesOnce(activeConfiguration({ State: 'Pending' }))
      .resolves(activeConfiguration());
    lambdaMock.on(CreateFunctionCommand).resolves({});
    lambdaMock.on(GetFunctionUrlConfigCommand).rejects(notFound('No URL'));

    // Act
    const created = await service.createFunction({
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
      .rejectsOnce(notFound())
      .resolves(activeConfiguration({ Runtime: 'python3.13' }));
    lambdaMock.on(CreateFunctionCommand).resolves({});
    lambdaMock.on(GetFunctionUrlConfigCommand).rejects(notFound());

    // Act
    await service.createFunction({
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
    const creation = service.createFunction({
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
    iamMock.on(DeleteRoleCommand).resolves({});
    lambdaMock.on(GetFunctionConfigurationCommand).rejects(notFound());
    lambdaMock
      .on(CreateFunctionCommand)
      .rejects(new ResourceConflictException({ message: 'Function already exist', $metadata: {} }));

    // Act
    const creation = service.createFunction({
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

describe('getFunction', () => {
  it('should include the function URL when there is one', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    lambdaMock
      .on(GetFunctionUrlConfigCommand)
      .resolves({ FunctionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/' });

    // Act
    const detail = await service.getFunction(FUNCTION_NAME);

    // Assert
    expect(detail.functionUrl).toBe('https://127.0.0.1:9297/_aws/lambda-url/abc/');
    expect(detail.logGroup).toBe(`/aws/lambda/${FUNCTION_NAME}`);
  });

  it('should not look up a URL for a published version', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration({ Version: '1' }));

    // Act
    const detail = await service.getFunction(FUNCTION_NAME, '1');

    // Assert
    expect(detail.version).toBe('1');
    expect(lambdaMock.commandCalls(GetFunctionUrlConfigCommand)).toHaveLength(0);
  });
});

describe('code', () => {
  const archive = zipSync({
    'index.mjs': strToU8('export const handler = async () => 1;\n'),
    'native.node': new Uint8Array([0, 1, 2]),
  });

  it('should read the text files of the package served at Code.Location', async () => {
    // Arrange
    lambdaMock.on(GetFunctionCommand).resolves({ Code: { Location: CODE_LOCATION } });
    downloadArchive.mockResolvedValue(archive);

    // Act
    const code = await service.getFunctionCode(FUNCTION_NAME);

    // Assert
    expect(downloadArchive).toHaveBeenCalledWith(CODE_LOCATION);
    expect(code.editable).toBe(true);
    expect(code.files.map((file) => file.path)).toEqual(['index.mjs']);
    expect(code.omittedFiles).toEqual([{ path: 'native.node', size: 3, reason: 'binary' }]);
  });

  it('should deploy the changed files into the current package and wait for the update', async () => {
    // Arrange
    lambdaMock.on(GetFunctionCommand).resolves({ Code: { Location: CODE_LOCATION } });
    downloadArchive.mockResolvedValue(archive);
    lambdaMock.on(UpdateFunctionCodeCommand).resolves({});
    lambdaMock
      .on(GetFunctionConfigurationCommand)
      .resolvesOnce(activeConfiguration())
      .resolvesOnce(activeConfiguration({ LastUpdateStatus: 'InProgress' }))
      .resolves(activeConfiguration());
    lambdaMock.on(GetFunctionUrlConfigCommand).rejects(notFound());

    // Act
    await service.deployFunctionCode(FUNCTION_NAME, [
      { path: 'index.mjs', content: 'export const handler = async () => 2;\n' },
    ]);

    // Assert
    const zip = lambdaMock.commandCalls(UpdateFunctionCodeCommand)[0]?.args[0].input.ZipFile;
    const entries = unzipSync(zip ?? new Uint8Array());
    expect(strFromU8(entries['index.mjs'] ?? new Uint8Array())).toContain('=> 2');
    expect(entries['native.node']).toEqual(new Uint8Array([0, 1, 2]));
    expect(lambdaMock.commandCalls(GetFunctionConfigurationCommand).length).toBeGreaterThan(2);
  });
});

describe('invokeFunction', () => {
  it('should decode the log tail and read the REPORT line', async () => {
    // Arrange
    const log = `START RequestId: ${REQUEST_ID} Version: $LATEST\nhi\nEND RequestId: ${REQUEST_ID}\nREPORT RequestId: ${REQUEST_ID}\tDuration: 4.47 ms\tBilled Duration: 5 ms\tMemory Size: 128 MB\n`;
    lambdaMock.on(InvokeCommand).resolves({
      StatusCode: 200,
      FunctionError: 'Unhandled',
      Payload: strToU8('{"errorMessage":"boom"}') as never,
      LogResult: Buffer.from(log).toString('base64'),
      ExecutedVersion: '$LATEST',
    });

    // Act
    const result = await service.invokeFunction(FUNCTION_NAME, {
      payload: '{}',
      invocationType: 'RequestResponse',
    });

    // Assert
    expect(lambdaMock.commandCalls(InvokeCommand)[0]?.args[0].input.LogType).toBe('Tail');
    expect(result.functionError).toBe('Unhandled');
    expect(result.payload).toBe('{"errorMessage":"boom"}');
    expect(result.logTail).toContain('hi');
    expect(result.requestId).toBe(REQUEST_ID);
    expect(result.report?.durationMs).toBe(4.47);
  });

  it('should not ask for a log tail for an asynchronous invocation', async () => {
    // Arrange
    lambdaMock
      .on(InvokeCommand)
      .resolves({ StatusCode: 202, $metadata: { requestId: REQUEST_ID } });

    // Act
    const result = await service.invokeFunction(FUNCTION_NAME, {
      payload: '{}',
      invocationType: 'Event',
    });

    // Assert
    expect(lambdaMock.commandCalls(InvokeCommand)[0]?.args[0].input.LogType).toBeUndefined();
    expect(result.statusCode).toBe(202);
    expect(result.logTail).toBeNull();
    expect(result.requestId).toBe(REQUEST_ID);
  });
});

describe('policies', () => {
  it('should map statements with their principal and condition', () => {
    // Arrange
    const document = JSON.stringify({
      Statement: [
        {
          Sid: 'apigw',
          Effect: 'Allow',
          Principal: { Service: 'apigateway.amazonaws.com' },
          Action: 'lambda:InvokeFunction',
          Resource: FUNCTION_ARN,
          Condition: { ArnLike: { 'AWS:SourceArn': 'arn:aws:execute-api:x' } },
        },
      ],
    });

    // Act
    const [statement] = toPolicyStatements(document);

    // Assert
    expect(statement).toMatchObject({
      sid: 'apigw',
      principal: 'apigateway.amazonaws.com',
      action: 'lambda:InvokeFunction',
    });
    expect(JSON.parse(statement?.condition ?? '{}')).toEqual({
      ArnLike: { 'AWS:SourceArn': 'arn:aws:execute-api:x' },
    });
  });

  it('should answer an empty policy when GetPolicy finds none for an existing function', async () => {
    // Arrange
    lambdaMock.on(GetPolicyCommand).rejects(notFound('The resource you requested does not exist.'));
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());

    // Act
    const policy = await service.getPolicy(FUNCTION_NAME);

    // Assert
    expect(policy).toEqual({ document: null, statements: [], revisionId: null });
  });

  it('should still answer 404 when the function itself is missing', async () => {
    // Arrange
    lambdaMock.on(GetPolicyCommand).rejects(notFound());
    lambdaMock.on(GetFunctionConfigurationCommand).rejects(notFound());

    // Act and assert
    await expect(service.getPolicy(FUNCTION_NAME)).rejects.toThrow('Function not found');
  });
});

describe('editable statements', () => {
  const TOPIC_ARN = `arn:aws:sns:${REGION}:${ACCOUNT_ID}:orders`;

  function statementWith(overrides: Record<string, unknown>) {
    const document = JSON.stringify({
      Statement: [
        {
          Sid: 'sid-1',
          Effect: 'Allow',
          Principal: { Service: 'sns.amazonaws.com' },
          Action: 'lambda:InvokeFunction',
          Resource: FUNCTION_ARN,
          ...overrides,
        },
      ],
    });
    return toPolicyStatements(document)[0];
  }

  it('should read a service statement with its source ARN and account', () => {
    // Act
    const statement = statementWith({
      Condition: {
        ArnLike: { 'AWS:SourceArn': TOPIC_ARN },
        StringEquals: { 'AWS:SourceAccount': ACCOUNT_ID },
      },
    });

    // Assert
    expect(statement?.editable).toEqual({
      principalType: 'service',
      principal: 'sns.amazonaws.com',
      action: 'lambda:InvokeFunction',
      sourceArn: TOPIC_ARN,
      sourceAccount: ACCOUNT_ID,
    });
  });

  it('should read an account statement as Lambda stores it', () => {
    // Act
    const statement = statementWith({ Principal: { AWS: `arn:aws:iam::${ACCOUNT_ID}:root` } });

    // Assert
    expect(statement?.editable).toEqual({
      principalType: 'account',
      principal: `arn:aws:iam::${ACCOUNT_ID}:root`,
      action: 'lambda:InvokeFunction',
      sourceArn: null,
      sourceAccount: null,
    });
  });

  it.each([
    ['a public principal', { Principal: '*' }],
    ['another action', { Action: 'lambda:InvokeFunctionUrl' }],
    ['a deny', { Effect: 'Deny' }],
    [
      'a condition the form cannot set',
      { Condition: { StringEquals: { 'lambda:FunctionUrlAuthType': 'NONE' } } },
    ],
    ['two principals', { Principal: { AWS: ['arn:aws:iam::111111111111:root', ACCOUNT_ID] } }],
  ])('should not offer to edit a statement with %s', (_case, overrides) => {
    // Act
    const statement = statementWith(overrides);

    // Assert
    expect(statement?.editable).toBeNull();
  });
});

describe('permissions', () => {
  const STATEMENT = {
    Sid: 'sns-orders',
    Effect: 'Allow',
    Principal: { Service: 'sns.amazonaws.com' },
    Action: 'lambda:InvokeFunction',
    Resource: FUNCTION_ARN,
    Condition: { ArnLike: { 'AWS:SourceArn': `arn:aws:sns:${REGION}:${ACCOUNT_ID}:orders` } },
  };
  const NEW_FIELDS = {
    principal: 'events.amazonaws.com',
    action: 'lambda:InvokeFunction',
    sourceArn: `arn:aws:events:${REGION}:${ACCOUNT_ID}:rule/orders`,
  };

  function policyWith(...statements: object[]) {
    return { Policy: JSON.stringify({ Version: '2012-10-17', Statement: statements }) };
  }

  it('should add the statement as entered and answer it', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).resolves({ Statement: JSON.stringify(STATEMENT) });

    // Act
    const statement = await service.addPermission(FUNCTION_NAME, {
      statementId: 'sns-orders',
      principal: 'sns.amazonaws.com',
      action: 'lambda:InvokeFunction',
      sourceArn: `arn:aws:sns:${REGION}:${ACCOUNT_ID}:orders`,
      sourceAccount: ACCOUNT_ID,
    });

    // Assert
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toEqual({
      FunctionName: FUNCTION_NAME,
      StatementId: 'sns-orders',
      Action: 'lambda:InvokeFunction',
      Principal: 'sns.amazonaws.com',
      SourceArn: `arn:aws:sns:${REGION}:${ACCOUNT_ID}:orders`,
      SourceAccount: ACCOUNT_ID,
    });
    expect(statement).toMatchObject({ sid: 'sns-orders', principal: 'sns.amazonaws.com' });
  });

  it('should let a taken statement ID fail with ResourceConflictException', async () => {
    // Arrange
    lambdaMock
      .on(AddPermissionCommand)
      .rejects(new ResourceConflictException({ message: 'exists', $metadata: {} }));

    // Act
    const result = service.addPermission(FUNCTION_NAME, {
      statementId: 'sns-orders',
      ...NEW_FIELDS,
    });

    // Assert
    await expect(result).rejects.toMatchObject({ name: 'ResourceConflictException' });
  });

  it('should replace a statement by removing it and adding it again under its ID', async () => {
    // Arrange
    lambdaMock.on(GetPolicyCommand).resolves(policyWith(STATEMENT));
    lambdaMock.on(RemovePermissionCommand).resolves({});
    lambdaMock
      .on(AddPermissionCommand)
      .resolves({ Statement: JSON.stringify({ ...STATEMENT, Principal: { Service: 'x' } }) });

    // Act
    await service.replacePermission(FUNCTION_NAME, 'sns-orders', NEW_FIELDS);

    // Assert
    expect(lambdaMock.commandCalls(RemovePermissionCommand)[0]?.args[0].input).toEqual({
      FunctionName: FUNCTION_NAME,
      StatementId: 'sns-orders',
    });
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
      StatementId: 'sns-orders',
      Principal: 'events.amazonaws.com',
      SourceArn: NEW_FIELDS.sourceArn,
    });
  });

  it('should put the old statement back when the new one is refused', async () => {
    // Arrange
    lambdaMock.on(GetPolicyCommand).resolves(policyWith(STATEMENT));
    lambdaMock.on(RemovePermissionCommand).resolves({});
    lambdaMock
      .on(AddPermissionCommand)
      .rejectsOnce(
        Object.assign(new Error('The provided principal was invalid.'), {
          name: 'InvalidParameterValueException',
        }),
      )
      .resolves({ Statement: JSON.stringify(STATEMENT) });

    // Act
    const result = service.replacePermission(FUNCTION_NAME, 'sns-orders', NEW_FIELDS);

    // Assert
    await expect(result).rejects.toThrow('The provided principal was invalid.');
    const restored = lambdaMock.commandCalls(AddPermissionCommand)[1]?.args[0].input;
    expect(restored).toEqual({
      FunctionName: FUNCTION_NAME,
      StatementId: 'sns-orders',
      Action: 'lambda:InvokeFunction',
      Principal: 'sns.amazonaws.com',
      SourceArn: `arn:aws:sns:${REGION}:${ACCOUNT_ID}:orders`,
      SourceAccount: undefined,
    });
  });

  it('should answer 404 for a statement the policy does not have', async () => {
    // Arrange
    lambdaMock.on(GetPolicyCommand).resolves(policyWith(STATEMENT));

    // Act
    const result = service.replacePermission(FUNCTION_NAME, 'missing', NEW_FIELDS);

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
      $metadata: { httpStatusCode: 404 },
    });
    expect(lambdaMock.commandCalls(RemovePermissionCommand)).toHaveLength(0);
  });

  it('should refuse to replace a statement it could not add back', async () => {
    // Arrange
    lambdaMock
      .on(GetPolicyCommand)
      .resolves(policyWith({ ...STATEMENT, Action: 'lambda:InvokeFunctionUrl' }));

    // Act
    const result = service.replacePermission(FUNCTION_NAME, 'sns-orders', NEW_FIELDS);

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'StatementNotEditable',
      $metadata: { httpStatusCode: 400 },
    });
    expect(lambdaMock.commandCalls(RemovePermissionCommand)).toHaveLength(0);
  });
});

describe('event source mappings', () => {
  it('should send an empty ScalingConfig to turn maximum concurrency off', async () => {
    // Arrange
    lambdaMock.on(UpdateEventSourceMappingCommand).resolves({ UUID: 'uuid-1', State: 'Updating' });

    // Act
    await service.updateEventSourceMapping('uuid-1', { maximumConcurrency: null });

    // Assert
    expect(
      lambdaMock.commandCalls(UpdateEventSourceMappingCommand)[0]?.args[0].input.ScalingConfig,
    ).toEqual({});
  });
});

describe('versions and aliases', () => {
  it('should list published versions without $LATEST', async () => {
    // Arrange
    lambdaMock.on(ListVersionsByFunctionCommand).resolves({
      Versions: [activeConfiguration(), activeConfiguration({ Version: '1' })],
    });

    // Act
    const versions = await service.listVersions(FUNCTION_NAME);

    // Assert
    expect(versions.map((version) => version.version)).toEqual(['1']);
  });

  it('should give alias weights in percent', () => {
    expect(
      toFunctionAlias({
        Name: 'live',
        FunctionVersion: '1',
        RoutingConfig: { AdditionalVersionWeights: { '2': 0.1 } },
      }).additionalVersionWeights,
    ).toEqual({ '2': 10 });
  });
});

describe('function URL', () => {
  it('should create the URL and add the public statement for auth type NONE', async () => {
    // Arrange
    const urlConfig = {
      FunctionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
      AuthType: 'NONE' as const,
    };
    lambdaMock.on(GetFunctionUrlConfigCommand).rejectsOnce(notFound()).resolves(urlConfig);
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    lambdaMock.on(CreateFunctionUrlConfigCommand).resolves(urlConfig);
    lambdaMock.on(GetPolicyCommand).rejects(notFound());
    lambdaMock.on(AddPermissionCommand).resolves({});

    // Act
    const saved = await service.putFunctionUrlConfig(FUNCTION_NAME, { authType: 'NONE' });

    // Assert
    expect(saved.functionUrl).toBe(urlConfig.FunctionUrl);
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
      StatementId: 'FunctionURLAllowPublicAccess',
      Action: 'lambda:InvokeFunctionUrl',
      Principal: '*',
      FunctionUrlAuthType: 'NONE',
    });
  });
});

describe('listRecentInvocations', () => {
  it('should list REPORT lines newest first', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    logsMock.on(FilterLogEventsCommand).resolves({
      events: [
        {
          timestamp: 1000,
          logStreamName: 'old',
          message: `REPORT RequestId: a\tDuration: 1.00 ms\tBilled Duration: 1 ms\tMemory Size: 128 MB`,
        },
        {
          timestamp: 2000,
          logStreamName: 'new',
          message: `REPORT RequestId: b\tDuration: 2.00 ms\tBilled Duration: 2 ms\tMemory Size: 128 MB`,
        },
      ],
    });

    // Act
    const invocations = await service.listRecentInvocations(FUNCTION_NAME);

    // Assert
    expect(invocations.map((item) => item.requestId)).toEqual(['b', 'a']);
    expect(logsMock.commandCalls(FilterLogEventsCommand)[0]?.args[0].input.logGroupName).toBe(
      `/aws/lambda/${FUNCTION_NAME}`,
    );
  });

  it('should answer no invocations while the log group does not exist', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    logsMock
      .on(FilterLogEventsCommand)
      .rejects(new LogsResourceNotFoundException({ message: 'missing', $metadata: {} }));

    // Act and assert
    await expect(service.listRecentInvocations(FUNCTION_NAME)).resolves.toEqual([]);
  });
});
