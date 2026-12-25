import {
  BedrockAgentCoreClient,
  InvokeAgentRuntimeCommand,
  type InvokeAgentRuntimeCommandOutput,
  RuntimeClientError,
  StopRuntimeSessionCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import {
  BedrockAgentCoreControlClient,
  GetAgentRuntimeCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createRuntimeRoutes } from './routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const dataMock = mockClient(BedrockAgentCoreClient);
const routes = withApiErrors(createRuntimeRoutes(createTestAgentCoreContext()));

const RUNTIME_ID = 'support-gbg23dp0qt';
const RUNTIME_ARN = `arn:aws:bedrock-agentcore:us-east-1:000000000000:runtime/${RUNTIME_ID}`;
const SESSION_ID = 'support-session-0000000000000000000000';
const REQUEST = { endpoint: 'DEFAULT', sessionId: SESSION_ID, payload: '{"prompt":"Bob"}' };

function answerWith(contentType: string, bytes: Uint8Array): InvokeAgentRuntimeCommandOutput {
  return {
    $metadata: {},
    runtimeSessionId: SESSION_ID,
    contentType,
    statusCode: 200,
    response: { transformToByteArray: () => Promise.resolve(bytes) },
  } as unknown as InvokeAgentRuntimeCommandOutput;
}

beforeEach(() => {
  controlMock.reset();
  dataMock.reset();
  controlMock.on(GetAgentRuntimeCommand).resolves({ agentRuntimeArn: RUNTIME_ARN });
});

describe('AgentCore agent invocations', () => {
  it('should send the payload to the endpoint and answer the text of the agent', async () => {
    // Arrange
    const text = '{"result":"Hi Bob"}';
    dataMock
      .on(InvokeAgentRuntimeCommand)
      .resolves(answerWith('application/json', new TextEncoder().encode(text)));

    // Act
    const response = await callRoute(
      routes,
      `/agent-runtimes/${RUNTIME_ID}/invocations`,
      'POST',
      REQUEST,
    );

    // Assert
    expect(response).toEqual({
      status: 200,
      body: {
        answer: {
          sessionId: SESSION_ID,
          contentType: 'application/json',
          sizeInBytes: text.length,
          text,
        },
      },
    });
    const input = dataMock.commandCalls(InvokeAgentRuntimeCommand)[0]?.args[0].input;
    expect(input).toMatchObject({
      agentRuntimeArn: RUNTIME_ARN,
      qualifier: 'DEFAULT',
      runtimeSessionId: SESSION_ID,
      contentType: 'application/json',
    });
    expect(new TextDecoder().decode(input?.payload as Uint8Array)).toBe(REQUEST.payload);
  });

  it('should name the size of an answer that is no text', async () => {
    dataMock
      .on(InvokeAgentRuntimeCommand)
      .resolves(answerWith('image/png', new Uint8Array([0x89, 0x50])));
    const response = await callRoute(
      routes,
      `/agent-runtimes/${RUNTIME_ID}/invocations`,
      'POST',
      REQUEST,
    );
    expect(response.body).toMatchObject({
      answer: { contentType: 'image/png', sizeInBytes: 2, text: null },
    });
  });

  it("should pass on the message when the agent's code fails", async () => {
    dataMock.on(InvokeAgentRuntimeCommand).rejects(
      new RuntimeClientError({
        message: 'Received error (500) from runtime.',
        $metadata: { httpStatusCode: 424 },
      }),
    );
    const response = await callRoute(
      routes,
      `/agent-runtimes/${RUNTIME_ID}/invocations`,
      'POST',
      REQUEST,
    );
    expect(response).toEqual({
      status: 400,
      body: {
        error: { code: 'RuntimeClientError', message: 'Received error (500) from runtime.' },
      },
    });
  });

  it('should end the call to the emulator when the user cancels the request', async () => {
    // Arrange
    const abortController = new AbortController();
    dataMock.on(InvokeAgentRuntimeCommand).callsFake(() => {
      abortController.abort();
      throw new Error('Request aborted');
    });

    // Act
    const response = await routes.request(`/agent-runtimes/${RUNTIME_ID}/invocations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(REQUEST),
      signal: abortController.signal,
    });

    // Assert
    expect(response.status).toBe(204);
    const args: readonly unknown[] =
      dataMock.commandCalls(InvokeAgentRuntimeCommand)[0]?.args ?? [];
    expect((args[1] as { abortSignal: AbortSignal }).abortSignal.aborted).toBe(true);
  });

  it('should end a session of an endpoint', async () => {
    dataMock.on(StopRuntimeSessionCommand).resolves({});
    const response = await callRoute(
      routes,
      `/agent-runtimes/${RUNTIME_ID}/sessions/${SESSION_ID}?endpoint=live`,
      'DELETE',
    );
    expect(response.status).toBe(204);
    expect(dataMock.commandCalls(StopRuntimeSessionCommand)[0]?.args[0].input).toEqual({
      agentRuntimeArn: RUNTIME_ARN,
      runtimeSessionId: SESSION_ID,
      qualifier: 'live',
    });
  });
});
