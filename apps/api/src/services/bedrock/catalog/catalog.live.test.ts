import { expect, it } from 'vitest';
import { describeLive, liveApp } from '../../../test/live-emulator.js';
import type { FoundationModelDto } from '../shared/shared-service.js';
import type { ConverseEventDto, ConverseReplyDto } from './catalog-service.js';

// The catalog area creates no resources: it reads the catalog and calls the runtime, so there is
// nothing to clean up afterwards
const EMULATOR_REPLY = 'No language model runs in this emulator.';
const TEXT_MODEL_ID = 'anthropic.claude-sonnet-4-5-20250929-v1:0';
const NOVA_PROFILE_ID = 'us.amazon.nova-micro-v1:0';
const EMBEDDING_MODEL_ID = 'amazon.titan-embed-text-v2:0';

const app = liveApp();

function postJson(path: string, body: unknown) {
  return app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function converse(body: unknown): Promise<ConverseReplyDto> {
  const response = await postJson('/api/bedrock/runtime/converse', body);
  expect(response.status).toBe(200);
  return ((await response.json()) as { reply: ConverseReplyDto }).reply;
}

describeLive('Bedrock catalog against the emulator', () => {
  it('should list the catalog and read one model by its URL-encoded id', async () => {
    // Act
    const listResponse = await app.request('/api/bedrock/foundation-models');
    const { models } = (await listResponse.json()) as { models: FoundationModelDto[] };
    const listed = models.find((model) => model.modelId === TEXT_MODEL_ID);
    const detailResponse = await app.request(
      `/api/bedrock/foundation-models/${encodeURIComponent(TEXT_MODEL_ID)}`,
    );
    const { model } = (await detailResponse.json()) as { model: FoundationModelDto };

    // Assert
    expect(listResponse.status).toBe(200);
    expect(models.length).toBeGreaterThan(0);
    expect(listed).toBeDefined();
    expect(detailResponse.status).toBe(200);
    expect(model).toEqual(listed);
  });

  it('should answer 400 for a model id the catalog does not know', async () => {
    // Act
    const response = await app.request('/api/bedrock/foundation-models/acme.unknown-model-v1');

    // Assert
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'ValidationException' } });
  });

  it('should answer the fixed reply with real usage, cut to the maximum length', async () => {
    // Act
    const full = await converse({
      modelId: TEXT_MODEL_ID,
      system: 'You are terse.',
      messages: [{ role: 'user', text: 'Hello there' }],
      inferenceConfig: { temperature: 0.5, topP: 0.9, maxTokens: 1000 },
    });
    const cut = await converse({
      modelId: TEXT_MODEL_ID,
      messages: [{ role: 'user', text: 'Hello there' }],
      inferenceConfig: { maxTokens: 5 },
    });

    // Assert
    expect(full.text.startsWith(EMULATOR_REPLY)).toBe(true);
    expect(full.stopReason).toBe('end_turn');
    expect(full.inputTokens).toBeGreaterThan(0);
    expect(full.outputTokens).toBeGreaterThan(0);
    expect(full.latencyMs).not.toBeNull();
    expect(cut.stopReason).toBe('max_tokens');
    expect(cut.outputTokens).toBe(5);
  });

  it('should stop at a stop sequence and carry on a multi-turn conversation', async () => {
    // Act
    const stopped = await converse({
      modelId: TEXT_MODEL_ID,
      messages: [{ role: 'user', text: 'Hello there' }],
      inferenceConfig: { stopSequences: ['emulator'] },
    });
    const secondTurn = await converse({
      modelId: NOVA_PROFILE_ID,
      messages: [
        { role: 'user', text: 'Hello there' },
        { role: 'assistant', text: EMULATOR_REPLY },
        { role: 'user', text: 'Tell me more' },
      ],
    });

    // Assert
    expect(stopped.stopReason).toBe('stop_sequence');
    // The emulator keeps the stop sequence at the end of the text
    expect(stopped.text).toBe('No language model runs in this emulator');
    expect(secondTurn.text.startsWith(EMULATOR_REPLY)).toBe(true);
  });

  it('should answer a tool call and count the tokens that go through the cache', async () => {
    // Arrange
    const request = {
      modelId: TEXT_MODEL_ID,
      system: 'You are terse.',
      messages: [{ role: 'user', text: 'What is the weather in Athens?' }],
      toolConfiguration: {
        tools: [
          {
            name: 'get_weather',
            // The cache of an earlier run must not answer the first call
            description: `The weather in a city ${crypto.randomUUID()}`,
            inputSchema: { type: 'object', properties: { city: { type: 'string' } } },
            strict: null,
          },
        ],
        toolChoice: { type: 'tool', name: 'get_weather' },
      },
      caching: 'MESSAGES',
    };

    // Act
    const first = await converse(request);
    const second = await converse(request);

    // Assert
    expect(first).toMatchObject({
      stopReason: 'tool_use',
      toolUses: [{ name: 'get_weather', input: expect.any(Object) }],
      cacheReadInputTokens: 0,
    });
    expect(first.cacheWriteInputTokens).toBeGreaterThan(0);
    expect(second.cacheReadInputTokens).toBe(first.cacheWriteInputTokens);
  });

  it('should stream the fixed reply in pieces and end with the usage', async () => {
    // Act
    const response = await postJson('/api/bedrock/runtime/converse-stream', {
      modelId: TEXT_MODEL_ID,
      messages: [{ role: 'user', text: 'Hello there' }],
    });
    const events = (await response.text())
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as ConverseEventDto);
    const texts = events.flatMap((event) => (event.type === 'text' ? [event.text] : []));

    // Assert
    expect(response.status).toBe(200);
    expect(texts.length).toBeGreaterThan(1);
    expect(texts.join('').startsWith(EMULATOR_REPLY)).toBe(true);
    expect(events.at(-1)).toMatchObject({
      type: 'end',
      stopReason: 'end_turn',
      outputTokens: expect.any(Number) as number,
      latencyMs: expect.any(Number) as number,
    });
  });

  it('should pass on the refusal of a model without Converse support', async () => {
    // Act
    const response = await postJson('/api/bedrock/runtime/converse', {
      modelId: EMBEDDING_MODEL_ID,
      messages: [{ role: 'user', text: 'Hello there' }],
    });

    // Assert
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'ValidationException' } });
  });

  it('should count the tokens of a prompt and its system prompt', async () => {
    // Act
    const prompt = await postJson('/api/bedrock/runtime/count-tokens', {
      modelId: TEXT_MODEL_ID,
      messages: [{ role: 'user', text: 'Hello there' }],
    });
    const withSystem = await postJson('/api/bedrock/runtime/count-tokens', {
      modelId: TEXT_MODEL_ID,
      system: 'You are terse.',
      messages: [{ role: 'user', text: 'Hello there' }],
    });
    const promptCount = (await prompt.json()) as { inputTokens: number };
    const withSystemCount = (await withSystem.json()) as { inputTokens: number };

    // Assert
    expect(prompt.status).toBe(200);
    expect(promptCount.inputTokens).toBeGreaterThan(0);
    expect(withSystemCount.inputTokens).toBeGreaterThan(promptCount.inputTokens);
  });
});
