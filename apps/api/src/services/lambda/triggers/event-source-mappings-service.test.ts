import { UpdateEventSourceMappingCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { updateEventSourceMapping } from './event-source-mappings-service.js';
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
    lambdaMock.on(UpdateEventSourceMappingCommand).resolves({ UUID: 'uuid-1', State: 'Updating' });

    // Act
    await updateEventSourceMapping(context, 'uuid-1', { maximumConcurrency: null });

    // Assert
    expect(
      lambdaMock.commandCalls(UpdateEventSourceMappingCommand)[0]?.args[0].input.ScalingConfig,
    ).toEqual({});
  });
});
