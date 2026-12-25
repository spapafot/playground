import { IAMClient, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import {
  GetFunctionConfigurationCommand,
  GetFunctionEventInvokeConfigCommand,
  LambdaClient,
  ListEventSourceMappingsCommand,
  PutFunctionEventInvokeConfigCommand,
  UpdateEventSourceMappingCommand,
  UpdateFunctionConfigurationCommand,
} from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  lambdaNotFound,
  TEST_FUNCTION_ARN,
  TEST_FUNCTION_NAME,
  withApiErrors,
} from '../lambda-test-context.js';
import { createAsyncInvocationRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const iamMock = mockClient(IAMClient);
const FUNCTION_PATH = `/functions/${TEST_FUNCTION_NAME}`;
const SETTINGS_PATH = `${FUNCTION_PATH}/async-invocation`;
const DESTINATIONS_PATH = `${FUNCTION_PATH}/destinations`;
const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:failed';
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:done';
const STREAM_ARN = 'arn:aws:dynamodb:us-east-1:000000000000:table/orders/stream/1';
const MAPPING_UUID = '3c1b6c2e-7f3f-4b8e-9a55-0d5a3a4b1c2d';
const routes = withApiErrors(createAsyncInvocationRoutes(createTestLambdaContext()));

beforeEach(() => {
  lambdaMock.reset();
  iamMock.reset();
  iamMock.on(PutRolePolicyCommand).resolves({});
  lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
  lambdaMock.on(GetFunctionEventInvokeConfigCommand).rejects(lambdaNotFound());
  lambdaMock.on(ListEventSourceMappingsCommand).resolves({ EventSourceMappings: [] });
  lambdaMock.on(PutFunctionEventInvokeConfigCommand).resolves({});
  lambdaMock.on(UpdateFunctionConfigurationCommand).resolves({});
  lambdaMock.on(UpdateEventSourceMappingCommand).resolves({});
});

function putConfigInput() {
  return lambdaMock.commandCalls(PutFunctionEventInvokeConfigCommand)[0]?.args[0].input;
}

describe('asynchronous invocation settings', () => {
  it("should answer Lambda's defaults for a function without a configuration", async () => {
    const response = await callRoute(routes, SETTINGS_PATH);

    expect(response.body).toEqual({
      asyncInvocation: {
        maximumRetryAttempts: 2,
        maximumEventAgeInSeconds: 21_600,
        onSuccessArn: null,
        onFailureArn: null,
        deadLetterArn: null,
      },
    });
  });

  it('should keep the destinations when the retries change', async () => {
    // Arrange
    lambdaMock.on(GetFunctionEventInvokeConfigCommand).resolves({
      MaximumRetryAttempts: 1,
      DestinationConfig: { OnFailure: { Destination: QUEUE_ARN } },
    });

    // Act
    const response = await callRoute(routes, SETTINGS_PATH, 'PUT', {
      maximumRetryAttempts: 0,
      maximumEventAgeInSeconds: 60,
      deadLetterArn: null,
    });

    // Assert
    expect(response.status).toBe(200);
    expect(putConfigInput()).toEqual({
      FunctionName: TEST_FUNCTION_NAME,
      MaximumRetryAttempts: 0,
      MaximumEventAgeInSeconds: 60,
      DestinationConfig: { OnSuccess: {}, OnFailure: { Destination: QUEUE_ARN } },
    });
    expect(lambdaMock.commandCalls(UpdateFunctionConfigurationCommand)).toHaveLength(0);
  });

  it('should change only the retries that were sent', async () => {
    // Arrange
    lambdaMock
      .on(GetFunctionConfigurationCommand)
      .resolves(activeConfiguration({ DeadLetterConfig: { TargetArn: QUEUE_ARN } }));
    lambdaMock.on(GetFunctionEventInvokeConfigCommand).resolves({
      MaximumRetryAttempts: 1,
      MaximumEventAgeInSeconds: 120,
    });

    // Act
    await callRoute(routes, SETTINGS_PATH, 'PUT', { maximumRetryAttempts: 0 });

    // Assert
    expect(putConfigInput()).toMatchObject({
      MaximumRetryAttempts: 0,
      MaximumEventAgeInSeconds: 120,
    });
    expect(lambdaMock.commandCalls(UpdateFunctionConfigurationCommand)).toHaveLength(0);
  });

  it('should put the dead-letter queue back when the other settings are refused', async () => {
    // Arrange
    lambdaMock
      .on(GetFunctionConfigurationCommand)
      .resolves(activeConfiguration({ DeadLetterConfig: { TargetArn: TOPIC_ARN } }));
    lambdaMock.on(PutFunctionEventInvokeConfigCommand).rejects(new Error('Refused'));

    // Act
    const response = await callRoute(routes, SETTINGS_PATH, 'PUT', {
      maximumRetryAttempts: 0,
      deadLetterArn: QUEUE_ARN,
    });

    // Assert
    expect(response.body).toMatchObject({ error: { message: 'Refused' } });
    expect(
      lambdaMock
        .commandCalls(UpdateFunctionConfigurationCommand)
        .map(({ args }) => args[0].input.DeadLetterConfig?.TargetArn),
    ).toEqual([QUEUE_ARN, TOPIC_ARN]);
  });

  it('should say that the new dead-letter queue stays when it cannot be put back', async () => {
    // Arrange
    lambdaMock
      .on(UpdateFunctionConfigurationCommand)
      .resolvesOnce({})
      .rejects(new Error('Too many requests'));
    lambdaMock.on(PutFunctionEventInvokeConfigCommand).rejects(new Error('Refused'));

    // Act
    const response = await callRoute(routes, SETTINGS_PATH, 'PUT', {
      maximumRetryAttempts: 0,
      deadLetterArn: QUEUE_ARN,
    });

    // Assert
    expect(response.body).toMatchObject({
      error: { message: 'Refused. The new dead-letter queue stays.' },
    });
  });

  it('should remove the dead-letter queue with an empty ARN', async () => {
    // Arrange
    lambdaMock
      .on(GetFunctionConfigurationCommand)
      .resolves(activeConfiguration({ DeadLetterConfig: { TargetArn: QUEUE_ARN } }));

    // Act
    await callRoute(routes, SETTINGS_PATH, 'PUT', {
      maximumRetryAttempts: 2,
      maximumEventAgeInSeconds: 21_600,
      deadLetterArn: null,
    });

    // Assert
    expect(
      lambdaMock.commandCalls(UpdateFunctionConfigurationCommand)[0]?.args[0].input,
    ).toMatchObject({ DeadLetterConfig: { TargetArn: '' } });
  });

  it.each([
    ['more than 2 retries', { maximumRetryAttempts: 3 }],
    ['an age under a minute', { maximumEventAgeInSeconds: 59 }],
    ['a dead-letter queue that is not an ARN', { deadLetterArn: 'failed' }],
  ])('should refuse %s', async (_case, overrides) => {
    const response = await callRoute(routes, SETTINGS_PATH, 'PUT', {
      maximumRetryAttempts: 2,
      maximumEventAgeInSeconds: 21_600,
      deadLetterArn: null,
      ...overrides,
    });

    expect(response.status).toBe(400);
    expect(lambdaMock.calls()).toHaveLength(0);
  });
});

describe('settings of a version', () => {
  it('should read the settings and destinations of the version in ?qualifier=', async () => {
    // Arrange
    lambdaMock.on(GetFunctionEventInvokeConfigCommand).resolves({ MaximumRetryAttempts: 0 });

    // Act
    const settings = await callRoute(routes, `${SETTINGS_PATH}?qualifier=1`);
    await callRoute(routes, `${DESTINATIONS_PATH}?qualifier=1`);

    // Assert
    expect(settings.body).toMatchObject({ asyncInvocation: { maximumRetryAttempts: 0 } });
    const names = [
      ...lambdaMock.commandCalls(GetFunctionEventInvokeConfigCommand),
      ...lambdaMock.commandCalls(ListEventSourceMappingsCommand),
    ].map((call) => call.args[0].input.FunctionName);
    expect(new Set(names)).toEqual(new Set([`${TEST_FUNCTION_NAME}:1`]));
  });

  it('should leave out the destinations of mappings to versions and aliases', async () => {
    // Arrange
    lambdaMock.on(ListEventSourceMappingsCommand).resolves({
      EventSourceMappings: [
        {
          UUID: MAPPING_UUID,
          FunctionArn: `${TEST_FUNCTION_ARN}:1`,
          EventSourceArn: STREAM_ARN,
          DestinationConfig: { OnFailure: { Destination: QUEUE_ARN } },
        },
      ],
    });

    // Act
    const response = await callRoute(routes, DESTINATIONS_PATH);

    // Assert
    expect(response.body).toEqual({ destinations: [] });
  });
});

describe('destinations', () => {
  it('should list asynchronous and event source mapping destinations together', async () => {
    // Arrange
    lambdaMock.on(GetFunctionEventInvokeConfigCommand).resolves({
      DestinationConfig: { OnSuccess: { Destination: TOPIC_ARN } },
    });
    lambdaMock.on(ListEventSourceMappingsCommand).resolves({
      EventSourceMappings: [
        {
          UUID: MAPPING_UUID,
          EventSourceArn: STREAM_ARN,
          DestinationConfig: { OnFailure: { Destination: QUEUE_ARN } },
        },
        { UUID: 'without-destination', EventSourceArn: STREAM_ARN },
      ],
    });

    // Act
    const response = await callRoute(routes, DESTINATIONS_PATH);

    // Assert
    expect(response.body).toEqual({
      destinations: [
        {
          condition: 'OnSuccess',
          destinationArn: TOPIC_ARN,
          eventSourceMappingUuid: null,
          eventSourceArn: null,
        },
        {
          condition: 'OnFailure',
          destinationArn: QUEUE_ARN,
          eventSourceMappingUuid: MAPPING_UUID,
          eventSourceArn: STREAM_ARN,
        },
      ],
    });
  });

  it('should add the permissions to the execution role before the destination', async () => {
    // Act
    const response = await callRoute(routes, DESTINATIONS_PATH, 'PUT', {
      condition: 'OnFailure',
      destinationArn: QUEUE_ARN,
      addRequiredPermissions: true,
    });

    // Assert
    expect(response.status).toBe(204);
    const policyInput = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
    expect(policyInput?.RoleName).toBe('existing-role');
    expect(policyInput?.PolicyName).toMatch(/^LambdaDestination-[0-9a-f]{12}$/);
    expect(JSON.parse(policyInput?.PolicyDocument ?? '{}').Statement).toEqual([
      { Effect: 'Allow', Action: ['sqs:SendMessage'], Resource: [QUEUE_ARN] },
    ]);
    expect(putConfigInput()?.DestinationConfig).toEqual({
      OnSuccess: {},
      OnFailure: { Destination: QUEUE_ARN },
    });
  });

  it('should set and remove the destination of an event source mapping', async () => {
    // Act
    await callRoute(routes, DESTINATIONS_PATH, 'PUT', {
      condition: 'OnFailure',
      destinationArn: QUEUE_ARN,
      eventSourceMappingUuid: MAPPING_UUID,
    });
    await callRoute(routes, DESTINATIONS_PATH, 'DELETE', {
      condition: 'OnFailure',
      eventSourceMappingUuid: MAPPING_UUID,
    });

    // Assert
    const inputs = lambdaMock
      .commandCalls(UpdateEventSourceMappingCommand)
      .map((call) => call.args[0].input.DestinationConfig);
    expect(inputs).toEqual([{ OnFailure: { Destination: QUEUE_ARN } }, { OnFailure: {} }]);
    expect(iamMock.calls()).toHaveLength(0);
  });

  it('should refuse a success destination for an event source mapping', async () => {
    const response = await callRoute(routes, DESTINATIONS_PATH, 'PUT', {
      condition: 'OnSuccess',
      destinationArn: QUEUE_ARN,
      eventSourceMappingUuid: MAPPING_UUID,
    });

    expect(response.status).toBe(400);
  });

  it('should refuse a service Lambda has no destinations for', async () => {
    const response = await callRoute(routes, DESTINATIONS_PATH, 'PUT', {
      condition: 'OnFailure',
      destinationArn: 'arn:aws:dynamodb:us-east-1:000000000000:table/orders',
    });

    expect(response.status).toBe(400);
    expect(putConfigInput()).toBeUndefined();
  });
});
