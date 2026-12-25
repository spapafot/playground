import {
  CreateEventSourceMappingCommand,
  GetEventSourceMappingCommand,
  LambdaClient,
  ListEventSourceMappingsCommand,
  UpdateEventSourceMappingCommand,
} from '@aws-sdk/client-lambda';
import {
  createEventSourceMapping,
  listEventSourceMappings,
  toEventSourceMapping,
  updateEventSourceMapping,
} from './event-source-mappings-service.js';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestLambdaContext } from '../lambda-test-context.js';

const lambdaMock = mockClient(LambdaClient);

const context = createTestLambdaContext();

beforeEach(() => {
  lambdaMock.reset();
});

describe('event source mappings', () => {
  it('should send an empty ScalingConfig to turn maximum concurrency off', async () => {
    // Arrange
    lambdaMock.on(GetEventSourceMappingCommand).resolves({ UUID: 'uuid-1' });
    lambdaMock.on(UpdateEventSourceMappingCommand).resolves({ UUID: 'uuid-1', State: 'Updating' });

    // Act
    await updateEventSourceMapping(context, 'uuid-1', { maximumConcurrency: null });

    // Assert
    expect(
      lambdaMock.commandCalls(UpdateEventSourceMappingCommand)[0]?.args[0].input.ScalingConfig,
    ).toEqual({});
  });

  it('should turn off what an update sets to null and leave the rest out', async () => {
    // Arrange
    lambdaMock.on(GetEventSourceMappingCommand).resolves({ UUID: 'uuid-1' });
    lambdaMock.on(UpdateEventSourceMappingCommand).resolves({ UUID: 'uuid-1' });

    // Act
    await updateEventSourceMapping(context, 'uuid-1', {
      kmsKeyArn: null,
      provisionedPollers: null,
      onFailureDestinationArn: null,
      metricsEnabled: false,
      filterPatterns: [],
    });

    // Assert
    const input = lambdaMock.commandCalls(UpdateEventSourceMappingCommand)[0]?.args[0].input;
    expect(JSON.parse(JSON.stringify(input))).toEqual({
      UUID: 'uuid-1',
      KMSKeyArn: '',
      ProvisionedPollerConfig: {},
      DestinationConfig: { OnFailure: {} },
      MetricsConfig: { Metrics: [] },
      FilterCriteria: { Filters: [] },
    });
  });

  it('should refuse new limits of the provisioned mode when they changed elsewhere', async () => {
    // Arrange
    lambdaMock.on(GetEventSourceMappingCommand).resolves({
      UUID: 'uuid-1',
      ProvisionedPollerConfig: { MinimumPollers: 3, MaximumPollers: 20 },
    });
    lambdaMock.on(UpdateEventSourceMappingCommand).resolves({ UUID: 'uuid-1' });
    const save = (loaded: { minimum: number; maximum: number }) =>
      updateEventSourceMapping(context, 'uuid-1', {
        provisionedPollers: { minimum: 2, maximum: 5 },
        loaded: { provisionedPollers: loaded },
      });

    // Act and assert
    await expect(save({ minimum: 1, maximum: 10 })).rejects.toMatchObject({
      name: 'ChangedSinceOpened',
    });
    expect(lambdaMock.commandCalls(UpdateEventSourceMappingCommand)).toHaveLength(0);
    await save({ minimum: 3, maximum: 20 });
    expect(lambdaMock.commandCalls(UpdateEventSourceMappingCommand)).toHaveLength(1);
  });

  it.each([
    [true, ['EventCount', 'ErrorCount']],
    [false, ['ErrorCount']],
  ])('should keep the other metrics when event counts are set to %s', async (enabled, metrics) => {
    // Arrange
    lambdaMock
      .on(GetEventSourceMappingCommand)
      .resolves({ UUID: 'uuid-1', MetricsConfig: { Metrics: ['EventCount', 'ErrorCount'] } });
    lambdaMock.on(UpdateEventSourceMappingCommand).resolves({ UUID: 'uuid-1' });

    // Act
    await updateEventSourceMapping(context, 'uuid-1', { metricsEnabled: enabled });

    // Assert
    const input = lambdaMock.commandCalls(UpdateEventSourceMappingCommand)[0]?.args[0].input;
    expect(input?.MetricsConfig).toEqual({ Metrics: metrics });
  });

  it('should name the queue and the credentials of an Amazon MQ broker', async () => {
    // Arrange
    lambdaMock.on(CreateEventSourceMappingCommand).resolves({ UUID: 'uuid-1' });

    // Act
    await createEventSourceMapping(context, 'my-function', {
      eventSourceArn: 'arn:aws:mq:us-east-1:000000000000:broker:orders:b-1',
      enabled: true,
      queue: 'orders',
      virtualHost: '/',
      credentialsSecretArn: 'arn:aws:secretsmanager:us-east-1:000000000000:secret:mq',
    });

    // Assert
    expect(
      lambdaMock.commandCalls(CreateEventSourceMappingCommand)[0]?.args[0].input,
    ).toMatchObject({
      Queues: ['orders'],
      SourceAccessConfigurations: [
        { Type: 'BASIC_AUTH', URI: 'arn:aws:secretsmanager:us-east-1:000000000000:secret:mq' },
        { Type: 'VIRTUAL_HOST', URI: '/' },
      ],
    });
  });

  it('should read the stream settings of a mapping', () => {
    const mapping = toEventSourceMapping({
      UUID: 'uuid-1',
      MaximumRetryAttempts: -1,
      TumblingWindowInSeconds: 30,
      MetricsConfig: { Metrics: ['EventCount'] },
      ProvisionedPollerConfig: { MinimumPollers: 1, MaximumPollers: 5 },
      DestinationConfig: { OnFailure: {} },
    });

    expect(mapping).toMatchObject({
      maximumRetryAttempts: -1,
      tumblingWindowInSeconds: 30,
      metricsEnabled: true,
      provisionedPollers: { minimum: 1, maximum: 5 },
      onFailureDestinationArn: null,
    });
  });

  it("should list only the function's own mappings for a bare function name", async () => {
    // Arrange
    const functionArn = 'arn:aws:lambda:us-east-1:000000000000:function:my-function';
    lambdaMock.on(ListEventSourceMappingsCommand).resolves({
      EventSourceMappings: [
        { UUID: 'function', FunctionArn: functionArn },
        { UUID: 'version', FunctionArn: `${functionArn}:1` },
        { UUID: 'alias', FunctionArn: `${functionArn}:live` },
      ],
    });

    // Act
    const mappings = await listEventSourceMappings(context, 'my-function');

    // Assert
    expect(mappings.map(({ uuid }) => uuid)).toEqual(['function']);
  });
});
