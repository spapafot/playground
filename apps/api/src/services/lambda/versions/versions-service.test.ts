import { ListVersionsByFunctionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { toFunctionAlias } from './aliases-service.js';
import { listVersions } from './versions-service.js';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  TEST_FUNCTION_NAME as FUNCTION_NAME,
  createTestLambdaContext,
} from '../lambda-test-context.js';

const lambdaMock = mockClient(LambdaClient);

const context = createTestLambdaContext();

beforeEach(() => {
  lambdaMock.reset();
});

describe('versions and aliases', () => {
  it('should list published versions without $LATEST', async () => {
    // Arrange
    lambdaMock.on(ListVersionsByFunctionCommand).resolves({
      Versions: [activeConfiguration(), activeConfiguration({ Version: '1' })],
    });

    // Act
    const versions = await listVersions(context, FUNCTION_NAME);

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
