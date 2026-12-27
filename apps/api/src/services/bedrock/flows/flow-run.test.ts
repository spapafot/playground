import { BedrockAgentClient, GetFlowCommand } from '@aws-sdk/client-bedrock-agent';
import {
  BedrockAgentRuntimeClient,
  type FlowResponseStream,
  InvokeFlowCommand,
  ValidationException,
} from '@aws-sdk/client-bedrock-agent-runtime';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createFlowsRoutes } from './routes.js';

const agentMock = mockClient(BedrockAgentClient);
const runtimeMock = mockClient(BedrockAgentRuntimeClient);
const routes = withApiErrors(createFlowsRoutes(createTestBedrockContext()));

const RUN_PATH = '/flows/FLOW123456/run';
const TIMESTAMP = new Date('2026-12-20T10:00:00.000Z');

function input(nodeName: string, name: string, document: string): FlowResponseStream {
  const fields = [{ nodeInputName: name, content: { document } }];
  return {
    flowTraceEvent: { trace: { nodeInputTrace: { nodeName, timestamp: TIMESTAMP, fields } } },
  };
}

function output(nodeName: string, name: string, document: string): FlowResponseStream {
  const fields = [{ nodeOutputName: name, content: { document } }];
  return {
    flowTraceEvent: { trace: { nodeOutputTrace: { nodeName, timestamp: TIMESTAMP, fields } } },
  };
}

async function* streamOf(events: FlowResponseStream[]): AsyncGenerator<FlowResponseStream> {
  yield* events;
}

describe('flow test run', () => {
  beforeEach(() => {
    agentMock.reset();
    runtimeMock.reset();
    agentMock.on(GetFlowCommand).resolves({
      definition: {
        nodes: [{ name: 'Start', type: 'Input', outputs: [{ name: 'document', type: 'String' }] }],
      },
    });
  });

  it('should run the draft and answer the outputs and one step per node', async () => {
    // Arrange
    runtimeMock.on(InvokeFlowCommand).resolves({
      responseStream: streamOf([
        output('Start', 'document', 'hi'),
        output('Shout', 'response', 'hi!'),
        input('Shout', 'text', 'hi'),
        input('Finish', 'document', 'hi!'),
        {
          flowOutputEvent: {
            nodeName: 'Finish',
            nodeType: undefined,
            content: { document: 'hi!' },
          },
        },
        { flowCompletionEvent: { completionReason: 'SUCCESS' } },
      ]),
    });

    // Act
    const { body } = await callRoute(routes, RUN_PATH, 'POST', { input: 'hi' });

    // Assert
    expect(body?.run).toEqual({
      outputs: [{ nodeName: 'Finish', content: 'hi!' }],
      steps: [
        { nodeName: 'Start', inputs: [], outputs: [{ name: 'document', content: 'hi' }] },
        {
          nodeName: 'Shout',
          inputs: [{ name: 'text', content: 'hi' }],
          outputs: [{ name: 'response', content: 'hi!' }],
        },
        { nodeName: 'Finish', inputs: [{ name: 'document', content: 'hi!' }], outputs: [] },
      ],
    });
    expect(runtimeMock.commandCalls(InvokeFlowCommand)[0]?.args[0].input).toEqual({
      flowIdentifier: 'FLOW123456',
      flowAliasIdentifier: 'TSTALIASID',
      enableTrace: true,
      inputs: [{ nodeName: 'Start', nodeOutputName: 'document', content: { document: 'hi' } }],
    });
  });

  it('should answer a failed run with 400 and without the debug output of the emulator', async () => {
    // Arrange
    runtimeMock.on(InvokeFlowCommand).rejects(
      new ValidationException({
        message: 'The function did not answer: not found (ServiceError(ServiceError { raw: ... }))',
        $metadata: {},
      }),
    );

    // Act
    const { status, body } = await callRoute(routes, RUN_PATH, 'POST', { input: 'hi' });

    // Assert
    expect(status).toBe(400);
    expect(body?.error).toMatchObject({ message: 'The function did not answer: not found' });
  });

  it('should refuse to run a flow without a flow input node', async () => {
    // Arrange
    agentMock.on(GetFlowCommand).resolves({});

    // Act
    const { status } = await callRoute(routes, RUN_PATH, 'POST', { input: 'hi' });

    // Assert
    expect(status).toBe(400);
    expect(runtimeMock.commandCalls(InvokeFlowCommand)).toHaveLength(0);
  });
});
