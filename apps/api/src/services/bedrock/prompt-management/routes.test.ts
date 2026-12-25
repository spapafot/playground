import {
  BedrockAgentClient,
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

    it('should refuse a system prompt that would cost the prompt its cache point', async () => {
      // Act
      const { response, sent } = await patchPrompt({
        template: { ...TEXT_TEMPLATE, system: 'Be brief' },
      });

      // Assert
      expect(response).toMatchObject({
        status: 400,
        body: { error: { message: expect.stringContaining('This prompt has a cache point.') } },
      });
      expect(sent).toBeUndefined();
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

    it('should refuse to rewrite messages that hold an image', async () => {
      // Arrange
      const variant: PromptVariant = {
        name: 'first',
        templateType: 'CHAT',
        templateConfiguration: {
          chat: {
            messages: [
              { role: 'user', content: [{ text: 'Look' }, { cachePoint: { type: 'default' } }] },
            ],
          },
        },
      };

      // Act
      const { response, sent } = await patchPrompt({ template: TEXT_TEMPLATE }, prompt(variant));

      // Assert
      expect(response.status).toBe(400);
      expect(sent).toBeUndefined();
    });
  });
});
