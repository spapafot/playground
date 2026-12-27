import {
  BedrockAgentClient,
  type ChatPromptTemplateConfiguration,
  CreatePromptCommand,
  CreatePromptVersionCommand,
  DeletePromptCommand,
  GetPromptCommand,
  type GetPromptResponse,
  ListPromptsCommand,
  type PromptVariant,
  UpdatePromptCommand,
} from '@aws-sdk/client-bedrock-agent';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createPromptManagementRoutes } from './routes.js';

const agentMock = mockClient(BedrockAgentClient);
const routes = withApiErrors(createPromptManagementRoutes(createTestBedrockContext()));

const PROMPT_ID = 'PROMPT1234';
const PROMPT_ARN = `arn:aws:bedrock:us-east-1:000000000000:prompt/${PROMPT_ID}`;
const PROMPT_PATH = `/prompts/${PROMPT_ID}`;
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';
const SAVED_AT = new Date('2026-12-20T10:00:00.000Z');
const TEXT_VARIANT: PromptVariant = {
  name: 'first',
  templateType: 'TEXT',
  templateConfiguration: {
    text: {
      text: 'Summarize {{topic}}',
      inputVariables: [{ name: 'topic' }],
      cachePoint: { type: 'default' },
    },
  },
  modelId: 'amazon.nova-pro-v1:0',
  inferenceConfiguration: { text: { temperature: 0.5, topP: 0.8999999761581421, maxTokens: 300 } },
  additionalModelRequestFields: { top_k: 3 },
  metadata: [{ key: 'owner', value: 'docs' }],
};
const CACHE_POINT = { cachePoint: { type: 'default' as const } };
const WEATHER_SCHEMA = { type: 'object', properties: { city: { type: 'string' } } };
const WEATHER = {
  name: 'get_weather',
  description: 'The weather in a city',
  inputSchema: WEATHER_SCHEMA,
  strict: true,
};
const CLOCK = { name: 'clock', description: null, inputSchema: { type: 'object' }, strict: null };
const WEATHER_TOOL = {
  toolSpec: {
    name: 'get_weather',
    description: 'The weather in a city',
    inputSchema: { json: WEATHER_SCHEMA },
    strict: true,
  },
};
const CLOCK_TOOL = { toolSpec: { name: 'clock', inputSchema: { json: { type: 'object' } } } };

function chatVariant(chat: Partial<ChatPromptTemplateConfiguration>): PromptVariant {
  return {
    name: 'first',
    templateType: 'CHAT',
    templateConfiguration: {
      chat: { messages: [{ role: 'user', content: [{ text: 'Hello' }] }], ...chat },
    },
  };
}

/** The tools and the system prompt are cached, the messages are not. */
const CHAT_VARIANT = chatVariant({
  system: [{ text: 'Be brief' }, CACHE_POINT],
  messages: [
    { role: 'user', content: [{ text: 'Hello' }] },
    { role: 'assistant', content: [{ text: 'Hi' }] },
    { role: 'user', content: [{ text: 'And {{topic}}?' }] },
  ],
  inputVariables: [{ name: 'topic' }],
  toolConfiguration: {
    tools: [WEATHER_TOOL, CLOCK_TOOL, CACHE_POINT],
    toolChoice: { any: {} },
  },
});
const TEXT_TEMPLATE = {
  system: '',
  messages: [{ role: 'user', text: 'Summarize {{topic}}' }],
};

function prompt(variant: PromptVariant | null = TEXT_VARIANT): GetPromptResponse {
  return {
    id: PROMPT_ID,
    arn: PROMPT_ARN,
    name: 'lc-prompt',
    description: 'Summaries',
    version: 'DRAFT',
    customerEncryptionKeyArn: KEY_ARN,
    defaultVariant: variant?.name,
    variants: variant ? [variant] : undefined,
    createdAt: SAVED_AT,
    updatedAt: SAVED_AT,
  };
}

/** The settings of TEXT_VARIANT as the GET route answers them. */
const SETTINGS = {
  modelId: 'amazon.nova-pro-v1:0',
  agentArn: null,
  temperature: 0.5,
  topP: 0.9,
  maxTokens: 300,
  stopSequences: [],
  additionalModelRequestFields: { top_k: 3 },
};

/** Saves over the stored prompt and answers what UpdatePrompt got. */
async function patchPrompt(body: unknown, stored = prompt()) {
  agentMock.on(GetPromptCommand).resolves(stored);
  agentMock.on(UpdatePromptCommand).resolves(stored);
  const response = await callRoute(routes, PROMPT_PATH, 'PATCH', body);
  return { response, sent: agentMock.commandCalls(UpdatePromptCommand)[0]?.args[0].input };
}

describe('prompt management routes', () => {
  beforeEach(() => agentMock.reset());

  it('should list the prompts of every page', async () => {
    // Arrange
    agentMock
      .on(ListPromptsCommand)
      .resolvesOnce({ promptSummaries: [prompt()], nextToken: 'more' })
      .resolvesOnce({ promptSummaries: [{ ...prompt(), id: 'PROMPT5678' }] });

    // Act
    const { body } = await callRoute(routes, '/prompts');

    // Assert
    expect(body?.prompts).toMatchObject([{ id: PROMPT_ID }, { id: 'PROMPT5678' }]);
  });

  it('should list the versions without the draft', async () => {
    // Arrange
    agentMock
      .on(ListPromptsCommand, { promptIdentifier: PROMPT_ID })
      .resolves({ promptSummaries: [prompt(), { ...prompt(), version: '1' }] });

    // Act
    const { body } = await callRoute(routes, `${PROMPT_PATH}/versions`);

    // Assert
    expect(body?.versions).toMatchObject([{ version: '1' }]);
  });

  it('should answer the messages and the settings of the draft', async () => {
    // Arrange
    agentMock.on(GetPromptCommand).resolves(prompt());

    // Act
    const { body } = await callRoute(routes, PROMPT_PATH);

    // Assert
    expect(body?.prompt).toMatchObject({
      kmsKeyArn: KEY_ARN,
      modelId: 'amazon.nova-pro-v1:0',
      template: { ...TEXT_TEMPLATE, type: 'TEXT', variables: ['topic'], hasOtherContent: false },
      temperature: 0.5,
      topP: 0.9,
      maxTokens: 300,
      additionalModelRequestFields: { top_k: 3 },
    });
  });

  it('should create a prompt without the fields that are empty', async () => {
    // Arrange
    agentMock.on(CreatePromptCommand).resolves(prompt(null));

    // Act
    const { status } = await callRoute(routes, '/prompts', 'POST', {
      name: 'lc-prompt',
      description: '',
      kmsKeyArn: KEY_ARN,
    });

    // Assert
    expect(status).toBe(201);
    expect(agentMock.commandCalls(CreatePromptCommand)[0]?.args[0].input).toEqual({
      name: 'lc-prompt',
      description: undefined,
      customerEncryptionKeyArn: KEY_ARN,
      tags: undefined,
    });
  });

  it.each([
    ['a name with spaces', { name: 'my prompt' }],
    ['a key alias', { name: 'lc-prompt', kmsKeyArn: 'alias/lc-key' }],
  ])('should refuse %s', async (_label, body) => {
    expect((await callRoute(routes, '/prompts', 'POST', body)).status).toBe(400);
  });

  it('should create and delete a version', async () => {
    // Arrange
    agentMock.on(CreatePromptVersionCommand).resolves({ ...prompt(), version: '2' });
    agentMock.on(DeletePromptCommand).resolves({ id: PROMPT_ID, version: '2' });

    // Act
    const created = await callRoute(routes, `${PROMPT_PATH}/versions`, 'POST', {});
    const deleted = await callRoute(routes, `${PROMPT_PATH}/versions/2`, 'DELETE');

    // Assert
    expect(created.body?.version).toMatchObject({ version: '2' });
    expect(deleted.status).toBe(204);
    expect(agentMock.commandCalls(DeletePromptCommand)[0]?.args[0].input).toEqual({
      promptIdentifier: PROMPT_ID,
      promptVersion: '2',
    });
  });

  describe('PATCH a prompt', () => {
    it('should keep everything that the request leaves out', async () => {
      // Act
      const { sent } = await patchPrompt({ description: 'New' });

      // Assert
      expect(sent).toEqual({
        promptIdentifier: PROMPT_ID,
        name: 'lc-prompt',
        description: 'New',
        customerEncryptionKeyArn: KEY_ARN,
        defaultVariant: 'first',
        variants: [TEXT_VARIANT],
      });
    });

    it('should keep the cache point and the metadata when the message changes', async () => {
      // Act
      const { sent } = await patchPrompt({
        template: { system: '', messages: [{ role: 'user', text: '{{a}} and {{ b }} and {{a}}' }] },
      });

      // Assert
      expect(sent?.variants?.[0]).toMatchObject({
        templateType: 'TEXT',
        templateConfiguration: {
          text: {
            text: '{{a}} and {{ b }} and {{a}}',
            inputVariables: [{ name: 'a' }, { name: 'b' }],
            cachePoint: { type: 'default' },
          },
        },
        metadata: TEXT_VARIANT.metadata,
      });
    });

    it('should turn a text prompt into a chat prompt when it gets a system prompt', async () => {
      // Arrange
      const variant = {
        ...TEXT_VARIANT,
        templateConfiguration: { text: { text: 'Summarize {{topic}}' } },
      };

      // Act
      const { sent } = await patchPrompt(
        { template: { ...TEXT_TEMPLATE, system: 'Be brief' } },
        prompt(variant),
      );

      // Assert
      expect(sent?.variants?.[0]).toMatchObject({
        templateType: 'CHAT',
        templateConfiguration: {
          chat: {
            system: [{ text: 'Be brief' }],
            messages: [{ role: 'user', content: [{ text: 'Summarize {{topic}}' }] }],
          },
        },
      });
    });

    it('should move the cache point to the last message when a text prompt becomes a chat prompt', async () => {
      // Act
      const { sent } = await patchPrompt({ template: { ...TEXT_TEMPLATE, system: 'Be brief' } });

      // Assert
      expect(sent?.variants?.[0]?.templateConfiguration?.chat).toMatchObject({
        system: [{ text: 'Be brief' }],
        messages: [{ role: 'user', content: [{ text: 'Summarize {{topic}}' }, CACHE_POINT] }],
      });
    });

    it('should change one inference setting and remove another', async () => {
      // Act
      const { sent } = await patchPrompt({
        settings: { ...SETTINGS, temperature: 1, maxTokens: null },
      });

      // Assert
      expect(sent?.variants?.[0]?.inferenceConfiguration).toEqual({
        text: {
          temperature: 1,
          topP: 0.8999999761581421,
          maxTokens: undefined,
          stopSequences: undefined,
        },
      });
    });

    it('should name the first variant when the prompt has none', async () => {
      // Act
      const { sent } = await patchPrompt({ template: TEXT_TEMPLATE }, prompt(null));

      // Assert
      expect(sent).toMatchObject({
        defaultVariant: 'variantOne',
        variants: [{ name: 'variantOne', templateType: 'TEXT' }],
      });
    });

    it('should refuse settings for a prompt without a message', async () => {
      // Act
      const { response, sent } = await patchPrompt({ settings: SETTINGS }, prompt(null));

      // Assert
      expect(response.status).toBe(400);
      expect(sent).toBeUndefined();
    });

    it('should replace the agent of a prompt with the chosen model', async () => {
      // Arrange
      const agentIdentifier =
        'arn:aws:bedrock:us-east-1:000000000000:agent-alias/AGENT12345/ALIAS12345';
      const variant = {
        ...TEXT_VARIANT,
        modelId: undefined,
        genAiResource: { agent: { agentIdentifier } },
      };

      // Act
      const { sent } = await patchPrompt(
        { settings: { ...SETTINGS, modelId: 'amazon.nova-lite-v1:0' } },
        prompt(variant),
      );

      // Assert
      expect(sent?.variants?.[0]).toMatchObject({
        modelId: 'amazon.nova-lite-v1:0',
        genAiResource: undefined,
      });
    });

    it.each([
      ['the model', { ...SETTINGS, modelId: 'amazon.nova-lite-v1:0' }],
      ['the stop sequences', { ...SETTINGS, stopSequences: ['END'] }],
      ['the additional fields', { ...SETTINGS, additionalModelRequestFields: { top_k: 5 } }],
    ])('should refuse settings when %s changed elsewhere meanwhile', async (_label, loaded) => {
      // Act
      const { response, sent } = await patchPrompt({
        settings: { ...loaded, maxTokens: 10 },
        loaded: { settings: loaded },
      });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(sent).toBeUndefined();
    });

    it('should put the agent back when the form still shows it', async () => {
      // Arrange
      const agentArn = 'arn:aws:bedrock:us-east-1:000000000000:agent-alias/AGENT12345/ALIAS12345';

      // Act
      const { sent } = await patchPrompt({
        settings: { ...SETTINGS, modelId: null, agentArn },
        loaded: { settings: SETTINGS },
      });

      // Assert
      expect(sent?.variants?.[0]).toMatchObject({
        modelId: undefined,
        genAiResource: { agent: { agentIdentifier: agentArn } },
      });
    });

    it('should refuse messages that were changed elsewhere meanwhile', async () => {
      // Act
      const { response, sent } = await patchPrompt({
        template: { system: '', messages: [{ role: 'user', text: 'Mine' }] },
        loaded: { template: { system: '', messages: [{ role: 'user', text: 'Older' }] } },
      });

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(sent).toBeUndefined();
    });

    it('should save another setting when only the messages were changed elsewhere', async () => {
      // Act
      const { response } = await patchPrompt({
        settings: { ...SETTINGS, temperature: 1 },
        loaded: { template: { system: '', messages: [{ role: 'user', text: 'Older' }] } },
      });

      // Assert
      expect(response.status).toBe(200);
    });

    it.each([
      ['an image', [{ text: 'Look' }, { image: { format: 'png', source: { bytes: 'eA==' } } }]],
      ['a cache point before the last message', [{ text: 'Look' }, CACHE_POINT]],
    ])('should refuse to rewrite messages that hold %s', async (_label, content) => {
      // Arrange
      const messages = [
        { role: 'user', content },
        { role: 'assistant', content: [{ text: 'Hi' }] },
      ];
      const variant = { ...CHAT_VARIANT, templateConfiguration: { chat: { messages } } };

      // Act
      const { response, sent } = await patchPrompt(
        { template: TEXT_TEMPLATE },
        prompt(variant as PromptVariant),
      );

      // Assert
      expect(response.status).toBe(400);
      expect(sent).toBeUndefined();
    });
  });

  describe('tools and prompt caching', () => {
    it('should answer the tools, the choice among them and what is cached', async () => {
      // Arrange
      agentMock.on(GetPromptCommand).resolves(prompt(CHAT_VARIANT));

      // Act
      const { body } = await callRoute(routes, PROMPT_PATH);

      // Assert
      expect(body?.prompt).toMatchObject({
        toolConfiguration: { tools: [WEATHER, CLOCK], toolChoice: { type: 'any' } },
        caching: 'SYSTEM',
        template: { system: 'Be brief', hasOtherContent: false },
      });
    });

    it('should turn a text prompt into a chat prompt when it gets a tool', async () => {
      // Act
      const { sent } = await patchPrompt({
        toolConfiguration: { tools: [WEATHER], toolChoice: { type: 'tool', name: 'get_weather' } },
      });

      // Assert
      expect(sent?.variants?.[0]).toEqual({
        ...TEXT_VARIANT,
        templateType: 'CHAT',
        templateConfiguration: {
          chat: {
            messages: [{ role: 'user', content: [{ text: 'Summarize {{topic}}' }, CACHE_POINT] }],
            inputVariables: [{ name: 'topic' }],
            toolConfiguration: {
              tools: [WEATHER_TOOL],
              toolChoice: { tool: { name: 'get_weather' } },
            },
          },
        },
      });
    });

    it('should keep the messages and the cache points when only a tool changes', async () => {
      // Act
      const { sent } = await patchPrompt(
        { toolConfiguration: { tools: [CLOCK], toolChoice: { type: 'any' } } },
        prompt(CHAT_VARIANT),
      );

      // Assert
      expect(sent?.variants?.[0]?.templateConfiguration?.chat).toEqual({
        ...CHAT_VARIANT.templateConfiguration?.chat,
        toolConfiguration: { tools: [CLOCK_TOOL, CACHE_POINT], toolChoice: { any: {} } },
      });
    });

    it('should not add a tool choice that the prompt does not have', async () => {
      // Arrange
      const variant = chatVariant({ toolConfiguration: { tools: [WEATHER_TOOL] } });

      // Act
      const { sent } = await patchPrompt(
        { toolConfiguration: { tools: [CLOCK], toolChoice: { type: 'auto' } } },
        prompt(variant),
      );

      // Assert
      const chat = sent?.variants?.[0]?.templateConfiguration?.chat;
      expect(chat?.toolConfiguration).toEqual({ tools: [CLOCK_TOOL], toolChoice: undefined });
    });

    it('should leave the tool configuration out when the last tool is removed', async () => {
      // Act
      const { sent } = await patchPrompt(
        { toolConfiguration: { tools: [], toolChoice: { type: 'auto' } } },
        prompt(CHAT_VARIANT),
      );

      // Assert
      const chat = sent?.variants?.[0]?.templateConfiguration?.chat;
      expect(chat?.toolConfiguration).toBeUndefined();
      expect(chat?.system).toEqual([{ text: 'Be brief' }, CACHE_POINT]);
    });

    it.each([
      ['NONE', [false, false, false]],
      ['TOOLS', [true, false, false]],
      ['SYSTEM', [true, true, false]],
      ['MESSAGES', [true, true, true]],
    ])('should place the cache points for %s', async (caching, expected) => {
      // Act
      const { sent } = await patchPrompt({ caching }, prompt(CHAT_VARIANT));

      // Assert
      const chat = sent?.variants?.[0]?.templateConfiguration?.chat;
      const parts = [chat?.toolConfiguration?.tools, chat?.system, chat?.messages?.[2]?.content];
      expect(parts.map((blocks) => blocks?.at(-1)?.cachePoint !== undefined)).toEqual(expected);
      expect(chat?.messages?.slice(0, 2)).toEqual(
        CHAT_VARIANT.templateConfiguration?.chat?.messages?.slice(0, 2),
      );
    });

    it('should cache the message of a text prompt without making it a chat prompt', async () => {
      // Arrange
      const variant = { ...TEXT_VARIANT, templateConfiguration: { text: { text: 'Hello' } } };

      // Act
      const { sent } = await patchPrompt({ caching: 'MESSAGES' }, prompt(variant));

      // Assert
      expect(sent?.variants?.[0]?.templateConfiguration).toEqual({
        text: { text: 'Hello', cachePoint: { type: 'default' } },
      });
    });

    it.each([
      ['TOOLS', 'The prompt has no tools to cache.'],
      ['SYSTEM', 'The prompt has no system prompt to cache.'],
    ])('should refuse to cache %s of a prompt without them', async (caching, message) => {
      // Act
      const { response, sent } = await patchPrompt({ caching });

      // Assert
      expect(response).toMatchObject({
        status: 400,
        body: { error: { message: expect.stringContaining(message) } },
      });
      expect(sent).toBeUndefined();
    });

    it.each([
      [
        'a tool',
        {
          toolConfiguration: { tools: [CLOCK], toolChoice: { type: 'any' } },
          loaded: {
            toolConfiguration: { tools: [WEATHER], toolChoice: { type: 'any' } },
          },
        },
      ],
      [
        'the tool choice',
        {
          toolConfiguration: { tools: [CLOCK], toolChoice: { type: 'any' } },
          loaded: {
            toolConfiguration: { tools: [WEATHER, CLOCK], toolChoice: { type: 'auto' } },
          },
        },
      ],
      ['the prompt caching', { caching: 'MESSAGES', loaded: { caching: 'NONE' } }],
    ])('should refuse a save when %s was changed elsewhere', async (_label, body) => {
      // Act
      const { response, sent } = await patchPrompt(body, prompt(CHAT_VARIANT));

      // Assert
      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(sent).toBeUndefined();
    });

    it.each([
      [
        'the tools to cache were removed',
        { caching: 'TOOLS', loaded: { caching: 'NONE' } },
        chatVariant({}),
      ],
      [
        'the caching of the system prompt was turned on',
        {
          template: { system: '', messages: [{ role: 'user', text: 'Hello' }] },
          loaded: { template: { system: 'Be brief', messages: [{ role: 'user', text: 'Hello' }] } },
        },
        chatVariant({ system: [{ text: 'Be brief' }, CACHE_POINT] }),
      ],
    ])('should answer a conflict when %s elsewhere', async (_label, body, stored) => {
      // Act
      const { response, sent } = await patchPrompt(body, prompt(stored));

      // Assert
      expect(response.status).toBe(409);
      expect(sent).toBeUndefined();
    });

    it.each([
      ['a name with a hyphen', { ...WEATHER, name: 'get-weather' }],
      ['a name of 65 characters', { ...WEATHER, name: 'a'.repeat(65) }],
      ['an empty description', { ...WEATHER, description: '' }],
    ])('should refuse a tool with %s', async (_label, tool) => {
      // Act
      const { response } = await patchPrompt({
        toolConfiguration: { tools: [tool], toolChoice: { type: 'auto' } },
      });

      // Assert
      expect(response.status).toBe(400);
    });
  });
});
