import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { strToU8 } from 'fflate';
import { invokeFunction } from './invocations-service.js';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  TEST_FUNCTION_NAME as FUNCTION_NAME,
  createTestLambdaContext,
} from '../lambda-test-context.js';

const lambdaMock = mockClient(LambdaClient);
const REQUEST_ID = '7b189ecd-68c1-4923-96e7-9fbbf946453e';
const context = createTestLambdaContext();

beforeEach(() => {
  lambdaMock.reset();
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
    const result = await invokeFunction(context, FUNCTION_NAME, {
      payload: '{}',
      invocationType: 'RequestResponse',
      tenantId: 'tenant-a',
    });

    // Assert
    expect(lambdaMock.commandCalls(InvokeCommand)[0]?.args[0].input).toMatchObject({
      LogType: 'Tail',
      TenantId: 'tenant-a',
    });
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
    const result = await invokeFunction(context, FUNCTION_NAME, {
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
