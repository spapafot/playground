import {
  BedrockClient,
  type FoundationModelSummary,
  GetFoundationModelCommand,
  ListFoundationModelsCommand,
} from '@aws-sdk/client-bedrock';
import {
  BedrockRuntimeClient,
  ConverseCommand,
  ConverseStreamCommand,
  type ConverseStreamOutput,
  CountTokensCommand,
} from '@aws-sdk/client-bedrock-runtime';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createCatalogRoutes } from './routes.js';

const bedrockMock = mockClient(BedrockClient);
const runtimeMock = mockClient(BedrockRuntimeClient);
const routes = withApiErrors(createCatalogRoutes(createTestBedrockContext()));

const MODEL_ID = 'anthropic.claude-sonnet-4-5-20250929-v1:0';
const MODEL_ARN = `arn:aws:bedrock:us-east-1::foundation-model/${MODEL_ID}`;
const MODEL_SUMMARY: FoundationModelSummary = {
  modelId: MODEL_ID,
  modelArn: MODEL_ARN,
  modelName: 'Claude Sonnet 4.5',
  providerName: 'Anthropic',
  inputModalities: ['TEXT', 'IMAGE'],
  outputModalities: ['TEXT'],
  responseStreamingSupported: true,
  customizationsSupported: [],
  inferenceTypesSupported: ['ON_DEMAND'],
  modelLifecycle: { status: 'ACTIVE' },
};
const MODEL_DTO = {
  modelId: MODEL_ID,
  modelArn: MODEL_ARN,
  modelName: 'Claude Sonnet 4.5',
  providerName: 'Anthropic',
  inputModalities: ['TEXT', 'IMAGE'],
  outputModalities: ['TEXT'],
  responseStreamingSupported: true,
  customizationsSupported: [],
  inferenceTypesSupported: ['ON_DEMAND'],
  lifecycleStatus: 'ACTIVE',
};
const EMULATOR_REPLY = 'No language model runs in this emulator.';

function awsError(name: string, httpStatusCode: number, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

beforeEach(() => {
  bedrockMock.reset();
  runtimeMock.reset();
});

describe('Bedrock catalog routes', () => {
  describe('GET /foundation-models', () => {
    it('should list the catalog under "models"', async () => {
      // Arrange
      bedrockMock.on(ListFoundationModelsCommand).resolves({ modelSummaries: [MODEL_SUMMARY] });

      // Act
      const response = await callRoute(routes, '/foundation-models');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ models: [MODEL_DTO] });
    });
  });

  describe('GET /foundation-models/:modelId', () => {
    it('should read the model named by a URL-encoded id', async () => {
      // Arrange
      bedrockMock.on(GetFoundationModelCommand).resolves({ modelDetails: MODEL_SUMMARY });

      // Act
      const response = await callRoute(
        routes,
        `/foundation-models/${encodeURIComponent(MODEL_ID)}`,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ model: MODEL_DTO });
      expect(bedrockMock.commandCalls(GetFoundationModelCommand)[0]?.args[0].input).toEqual({
        modelIdentifier: MODEL_ID,
      });
    });

    it('should answer 404 for a retired model', async () => {
      // Arrange
      bedrockMock
        .on(GetFoundationModelCommand)
        .rejects(
          awsError(
            'ResourceNotFoundException',
            404,
            'This model version has reached the end of its life.',
          ),
        );

      // Act
      const response = await callRoute(routes, '/foundation-models/amazon.titan-text-express-v1');

      // Assert
      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: {
          code: 'ResourceNotFoundException',
          message: 'This model version has reached the end of its life.',
        },
      });
    });
  });

  describe('POST /runtime/converse', () => {
    it('should send the conversation, system prompt and settings and map the reply', async () => {
      // Arrange
      runtimeMock.on(ConverseCommand).resolves({
        output: { message: { role: 'assistant', content: [{ text: 'No language model runs' }] } },
        stopReason: 'max_tokens',
        usage: { inputTokens: 12, outputTokens: 4, totalTokens: 16 },
        metrics: { latencyMs: 3 },
      });

      // Act
      const response = await callRoute(routes, '/runtime/converse', 'POST', {
        modelId: MODEL_ID,
        system: 'You are terse.',
        messages: [
          { role: 'user', text: 'Hello' },
          { role: 'assistant', text: EMULATOR_REPLY },
          { role: 'user', text: 'Tell me more' },
        ],
        inferenceConfig: { temperature: 0.5, topP: 0.9, maxTokens: 4, stopSequences: ['END'] },
      });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        reply: {
          text: 'No language model runs',
          toolUses: [],
          stopReason: 'max_tokens',
          inputTokens: 12,
          outputTokens: 4,
          totalTokens: 16,
          latencyMs: 3,
          cacheReadInputTokens: null,
          cacheWriteInputTokens: null,
        },
      });
      expect(runtimeMock.commandCalls(ConverseCommand)[0]?.args[0].input).toEqual({
        modelId: MODEL_ID,
        system: [{ text: 'You are terse.' }],
        messages: [
          { role: 'user', content: [{ text: 'Hello' }] },
          { role: 'assistant', content: [{ text: EMULATOR_REPLY }] },
          { role: 'user', content: [{ text: 'Tell me more' }] },
        ],
        inferenceConfig: { temperature: 0.5, topP: 0.9, maxTokens: 4, stopSequences: ['END'] },
      });
    });

    it('should leave out a blank system prompt and empty settings', async () => {
      // Arrange
      runtimeMock.on(ConverseCommand).resolves({
        output: { message: { role: 'assistant', content: [{ text: EMULATOR_REPLY }] } },
        stopReason: 'end_turn',
      });

      // Act
      const response = await callRoute(routes, '/runtime/converse', 'POST', {
        modelId: MODEL_ID,
        system: '  ',
        messages: [{ role: 'user', text: 'Hello' }],
        inferenceConfig: { stopSequences: [] },
      });

      // Assert
      expect(response.body).toEqual({
        reply: {
          text: EMULATOR_REPLY,
          toolUses: [],
          stopReason: 'end_turn',
          inputTokens: null,
          outputTokens: null,
          totalTokens: null,
          latencyMs: null,
          cacheReadInputTokens: null,
          cacheWriteInputTokens: null,
        },
      });
      const input = runtimeMock.commandCalls(ConverseCommand)[0]?.args[0].input;
      expect(input?.system).toBeUndefined();
      expect(input?.inferenceConfig).toBeUndefined();
    });

    it('should send the tools and the cache points and map the tool call', async () => {
      // Arrange
      runtimeMock.on(ConverseCommand).resolves({
        output: {
          message: {
            role: 'assistant',
            content: [{ toolUse: { toolUseId: 'tool-1', name: 'lookup', input: { id: 'id' } } }],
          },
        },
        stopReason: 'tool_use',
        usage: {
          inputTokens: 0,
          outputTokens: 6,
          totalTokens: 26,
          cacheReadInputTokens: 5,
          cacheWriteInputTokens: 15,
        },
      });
      const inputSchema = { type: 'object', properties: { id: { type: 'string' } } };
      const cachePoint = { type: 'default' };

      // Act
      const response = await callRoute(routes, '/runtime/converse', 'POST', {
        modelId: MODEL_ID,
        system: 'You are terse.',
        messages: [
          { role: 'user', text: 'Hello' },
          { role: 'user', text: 'Look it up' },
        ],
        toolConfiguration: {
          tools: [{ name: 'lookup', description: null, inputSchema, strict: null }],
          toolChoice: { type: 'any' },
        },
        caching: 'MESSAGES',
      });

      // Assert
      expect(response.body?.reply).toMatchObject({
        text: '',
        toolUses: [{ name: 'lookup', input: { id: 'id' } }],
        stopReason: 'tool_use',
        cacheReadInputTokens: 5,
        cacheWriteInputTokens: 15,
      });
      expect(runtimeMock.commandCalls(ConverseCommand)[0]?.args[0].input).toEqual({
        modelId: MODEL_ID,
        system: [{ text: 'You are terse.' }, { cachePoint }],
        messages: [
          { role: 'user', content: [{ text: 'Hello' }] },
          { role: 'user', content: [{ text: 'Look it up' }, { cachePoint }] },
        ],
        toolConfig: {
          tools: [
            { toolSpec: { name: 'lookup', inputSchema: { json: inputSchema } } },
            { cachePoint },
          ],
          toolChoice: { any: {} },
        },
      });
    });

    it('should join the text blocks of a reply and skip the others', async () => {
      // Arrange
      runtimeMock.on(ConverseCommand).resolves({
        output: {
          message: {
            role: 'assistant',
            content: [
              { text: 'No language ' },
              { toolUse: { toolUseId: 'tool-1', name: 'lookup', input: {} } },
              { text: 'model runs.' },
            ],
          },
        },
      });

      // Act
      const response = await callRoute(routes, '/runtime/converse', 'POST', {
        modelId: MODEL_ID,
        messages: [{ role: 'user', text: 'Hello' }],
      });

      // Assert
      expect(response.body).toMatchObject({ reply: { text: 'No language model runs.' } });
    });

    it.each([
      ['a temperature above 1', { temperature: 1.5 }],
      ['a negative top P', { topP: -0.1 }],
      ['a fractional maximum length', { maxTokens: 10.5 }],
      ['an empty stop sequence', { stopSequences: [''] }],
    ])('should refuse %s before calling the emulator', async (_label, inferenceConfig) => {
      // Act
      const response = await callRoute(routes, '/runtime/converse', 'POST', {
        modelId: MODEL_ID,
        messages: [{ role: 'user', text: 'Hello' }],
        inferenceConfig,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
      expect(runtimeMock.commandCalls(ConverseCommand)).toHaveLength(0);
    });

    it('should refuse a conversation without messages', async () => {
      // Act
      const response = await callRoute(routes, '/runtime/converse', 'POST', {
        modelId: MODEL_ID,
        messages: [],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(runtimeMock.commandCalls(ConverseCommand)).toHaveLength(0);
    });

    it('should pass on the emulator refusing a model without Converse support', async () => {
      // Arrange
      runtimeMock
        .on(ConverseCommand)
        .rejects(
          awsError(
            'ValidationException',
            400,
            'The model amazon.titan-embed-text-v2:0 does not support the Converse API.',
          ),
        );

      // Act
      const response = await callRoute(routes, '/runtime/converse', 'POST', {
        modelId: 'amazon.titan-embed-text-v2:0',
        messages: [{ role: 'user', text: 'Hello' }],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: 'ValidationException',
          message: 'The model amazon.titan-embed-text-v2:0 does not support the Converse API.',
        },
      });
    });
  });

  describe('POST /runtime/converse-stream', () => {
    const REQUEST = { modelId: MODEL_ID, messages: [{ role: 'user', text: 'Hello' }] };

    async function* streamOf(...events: ConverseStreamOutput[]) {
      yield* events;
    }

    it('should answer one line for each piece of text, then the usage', async () => {
      // Arrange
      runtimeMock.on(ConverseStreamCommand).resolves({
        stream: streamOf(
          { messageStart: { role: 'assistant' } },
          { contentBlockDelta: { contentBlockIndex: 0, delta: { text: 'No language ' } } },
          { contentBlockDelta: { contentBlockIndex: 0, delta: { text: 'model runs.' } } },
          { contentBlockStop: { contentBlockIndex: 0 } },
          { messageStop: { stopReason: 'end_turn' } },
          {
            metadata: {
              usage: { inputTokens: 1, outputTokens: 5, totalTokens: 6 },
              metrics: { latencyMs: 2 },
            },
          },
        ),
      });

      // Act
      const response = await routes.request('/runtime/converse-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...REQUEST, system: 'Be terse.', inferenceConfig: { topP: 0.5 } }),
      });
      const lines = (await response.text()).trim().split('\n');

      // Assert
      expect(response.headers.get('Content-Type')).toBe('application/x-ndjson');
      expect(lines.map((line) => JSON.parse(line) as unknown)).toEqual([
        { type: 'text', text: 'No language ' },
        { type: 'text', text: 'model runs.' },
        {
          type: 'end',
          stopReason: 'end_turn',
          inputTokens: 1,
          outputTokens: 5,
          totalTokens: 6,
          latencyMs: 2,
        },
      ]);
      expect(runtimeMock.commandCalls(ConverseStreamCommand)[0]?.args[0].input).toMatchObject({
        modelId: MODEL_ID,
        system: [{ text: 'Be terse.' }],
        messages: [{ role: 'user', content: [{ text: 'Hello' }] }],
        inferenceConfig: { topP: 0.5 },
      });
    });

    it('should answer a refusal before the first piece with its status', async () => {
      // Arrange
      const message = 'The model is unsupported for streaming.';
      runtimeMock.on(ConverseStreamCommand).rejects(awsError('ValidationException', 400, message));

      // Act
      const response = await callRoute(routes, '/runtime/converse-stream', 'POST', REQUEST);

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: { code: 'ValidationException', message } });
    });
  });

  describe('POST /runtime/count-tokens', () => {
    it('should count the tokens of a Converse body', async () => {
      // Arrange
      runtimeMock.on(CountTokensCommand).resolves({ inputTokens: 6 });

      // Act
      const response = await callRoute(routes, '/runtime/count-tokens', 'POST', {
        modelId: MODEL_ID,
        system: 'You are terse.',
        messages: [{ role: 'user', text: 'Hello there' }],
      });

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ inputTokens: 6 });
      expect(runtimeMock.commandCalls(CountTokensCommand)[0]?.args[0].input).toEqual({
        modelId: MODEL_ID,
        input: {
          converse: {
            system: [{ text: 'You are terse.' }],
            messages: [{ role: 'user', content: [{ text: 'Hello there' }] }],
          },
        },
      });
    });

    it('should refuse an empty prompt', async () => {
      // Act
      const response = await callRoute(routes, '/runtime/count-tokens', 'POST', {
        modelId: MODEL_ID,
        messages: [{ role: 'user', text: '' }],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(runtimeMock.commandCalls(CountTokensCommand)).toHaveLength(0);
    });

    it('should pass on a model that cannot count tokens', async () => {
      // Arrange
      runtimeMock
        .on(CountTokensCommand)
        .rejects(
          awsError(
            'ValidationException',
            400,
            "The provided model doesn't support counting tokens.",
          ),
        );

      // Act
      const response = await callRoute(routes, '/runtime/count-tokens', 'POST', {
        modelId: 'amazon.nova-lite-v1:0',
        messages: [{ role: 'user', text: 'Hello there' }],
      });

      // Assert
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ error: { code: 'ValidationException' } });
    });
  });
});
