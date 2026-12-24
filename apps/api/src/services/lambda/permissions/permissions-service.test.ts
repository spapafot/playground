import {
  AddPermissionCommand,
  GetFunctionConfigurationCommand,
  GetPolicyCommand,
  RemovePermissionCommand,
  ResourceConflictException,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import {
  addPermission,
  type EditablePermission,
  getPolicy,
  replacePermission,
  toPolicyStatements,
} from './permissions-service.js';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  lambdaNotFound,
  TEST_ACCOUNT_ID as ACCOUNT_ID,
  TEST_FUNCTION_ARN as FUNCTION_ARN,
  TEST_FUNCTION_NAME as FUNCTION_NAME,
  TEST_REGION as REGION,
  createTestLambdaContext,
} from '../lambda-test-context.js';

const lambdaMock = mockClient(LambdaClient);

const context = createTestLambdaContext();

beforeEach(() => {
  lambdaMock.reset();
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
    lambdaMock
      .on(GetPolicyCommand)
      .rejects(lambdaNotFound('The resource you requested does not exist.'));
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());

    // Act
    const policy = await getPolicy(context, FUNCTION_NAME);

    // Assert
    expect(policy).toEqual({ document: null, statements: [], revisionId: null });
  });

  it('should still answer 404 when the function itself is missing', async () => {
    // Arrange
    lambdaMock.on(GetPolicyCommand).rejects(lambdaNotFound());
    lambdaMock.on(GetFunctionConfigurationCommand).rejects(lambdaNotFound());

    // Act and assert
    await expect(getPolicy(context, FUNCTION_NAME)).rejects.toThrow('Function not found');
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
    const statement = await addPermission(context, FUNCTION_NAME, {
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
    const result = addPermission(context, FUNCTION_NAME, {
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
    await replacePermission(context, FUNCTION_NAME, 'sns-orders', NEW_FIELDS);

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
    const result = replacePermission(context, FUNCTION_NAME, 'sns-orders', NEW_FIELDS);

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

  it('should say that the statement is gone when the old one cannot be put back either', async () => {
    // Arrange
    lambdaMock.on(GetPolicyCommand).resolves(policyWith(STATEMENT));
    lambdaMock.on(RemovePermissionCommand).resolves({});
    lambdaMock.on(AddPermissionCommand).rejects(new Error('The provided principal was invalid.'));

    // Act
    const result = replacePermission(context, FUNCTION_NAME, 'sns-orders', NEW_FIELDS);

    // Assert
    await expect(result).rejects.toThrow(
      'The provided principal was invalid. Statement sns-orders is no longer in the policy, because the old one could not be put back.',
    );
  });

  it('should refuse to replace a statement that changed since the form opened', async () => {
    // Arrange
    lambdaMock.on(GetPolicyCommand).resolves(policyWith(STATEMENT));
    const { statements } = await getPolicy(context, FUNCTION_NAME);
    const loaded = {
      ...(statements[0]?.editable as EditablePermission),
      sourceArn: `arn:aws:sns:${REGION}:${ACCOUNT_ID}:old-topic`,
    };

    // Act
    const result = replacePermission(context, FUNCTION_NAME, 'sns-orders', {
      ...NEW_FIELDS,
      loaded,
    });

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
      $metadata: { httpStatusCode: 409 },
    });
    expect(lambdaMock.commandCalls(RemovePermissionCommand)).toHaveLength(0);
  });

  it('should answer 404 for a statement the policy does not have', async () => {
    // Arrange
    lambdaMock.on(GetPolicyCommand).resolves(policyWith(STATEMENT));

    // Act
    const result = replacePermission(context, FUNCTION_NAME, 'missing', NEW_FIELDS);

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
    const result = replacePermission(context, FUNCTION_NAME, 'sns-orders', NEW_FIELDS);

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'StatementNotEditable',
      $metadata: { httpStatusCode: 400 },
    });
    expect(lambdaMock.commandCalls(RemovePermissionCommand)).toHaveLength(0);
  });
});
