import { GetPromptCommand, UpdatePromptCommand } from '@aws-sdk/client-bedrock-agent';
import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  createLiveBedrockContext,
  createLiveKmsKey,
  deleteLiveKmsKey,
} from '../bedrock-live-context.js';
import type { PromptDto, PromptSummaryDto } from './prompts-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const MODEL_ID = 'amazon.nova-pro-v1:0';
const NO_SETTINGS = {
  modelId: null,
  agentArn: null,
  temperature: null,
  topP: null,
  maxTokens: null,
  stopSequences: [],
  additionalModelRequestFields: null,
};

describeLive('Bedrock prompt management (live)', () => {
  const app = liveApp();
  const context = createLiveBedrockContext();
  const createdPromptIds: string[] = [];
  let kmsKeyId: string | null = null;

  async function send<Body>(path: string, method = 'GET', body?: unknown) {
    const response = await app.request(`/api/bedrock/prompts${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as Body };
  }

  async function createPrompt(fields: Record<string, unknown> = {}): Promise<PromptDto> {
    const { status, body } = await send<{ prompt: PromptDto }>('', 'POST', {
      name: uniqueName('lc-br-prompt'),
      ...fields,
    });
    expect(status, JSON.stringify(body)).toBe(HTTP_CREATED);
    createdPromptIds.push(body.prompt.id);
    return body.prompt;
  }

  afterAll(async () => {
    for (const id of createdPromptIds) await send(`/${id}`, 'DELETE');
    if (kmsKeyId) await deleteLiveKmsKey(app, kmsKeyId);
  });

  it('should create, configure, version and delete a prompt', async () => {
    // Arrange
    const { id, name } = await createPrompt({ description: 'First', tags: { team: 'lc' } });
    const settings = {
      ...NO_SETTINGS,
      modelId: MODEL_ID,
      temperature: 0.7,
      topP: 0.9,
      maxTokens: 200,
      stopSequences: ['END'],
      additionalModelRequestFields: { inferenceConfig: { topK: 20 } },
    };

    // Act
    const saved = await send<{ prompt: PromptDto }>(`/${id}`, 'PATCH', {
      template: {
        system: 'Answer in {{language}}',
        messages: [
          { role: 'user', text: 'Hello' },
          { role: 'assistant', text: 'Hi' },
          { role: 'user', text: 'Tell me about {{topic}}' },
        ],
      },
      settings,
    });
    const version = await send<{ version: PromptSummaryDto }>(`/${id}/versions`, 'POST', {
      description: 'Snapshot',
    });
    await send(`/${id}`, 'PATCH', { settings: { ...settings, temperature: 0.1 } });
    const snapshot = await send<{ prompt: PromptDto }>(`/${id}/versions/1`);
    const versions = await send<{ versions: PromptSummaryDto[] }>(`/${id}/versions`);
    const list = await send<{ prompts: PromptSummaryDto[] }>('');
    const deletedVersion = await send(`/${id}/versions/1`, 'DELETE');
    const deleted = await send(`/${id}`, 'DELETE');

    // Assert
    expect(saved.body.prompt).toMatchObject({
      name,
      description: 'First',
      ...settings,
      template: { type: 'CHAT', variables: ['language', 'topic'], hasOtherContent: false },
    });
    expect(version.body.version).toMatchObject({ version: '1', description: 'Snapshot' });
    expect(snapshot.body.prompt.temperature).toBe(0.7);
    expect(versions.body.versions.map((item) => item.version)).toEqual(['1']);
    expect(list.body.prompts).toContainEqual(expect.objectContaining({ id, version: 'DRAFT' }));
    expect([deletedVersion.status, deleted.status]).toEqual([HTTP_NO_CONTENT, HTTP_NO_CONTENT]);
    expect((await send(`/${id}`)).status).toBe(HTTP_NOT_FOUND);
  });

  it('should keep the KMS key and what the builder does not show', async () => {
    // Arrange
    kmsKeyId = await createLiveKmsKey(app, uniqueName('lc-br-prompt'));
    const kmsKeyArn = `arn:aws:kms:us-east-1:000000000000:key/${kmsKeyId}`;
    const { id, name } = await createPrompt({ kmsKeyArn });
    const variant = {
      name: 'special',
      templateType: 'TEXT' as const,
      templateConfiguration: {
        text: { text: 'Say {{word}}', inputVariables: [{ name: 'word' }] },
      },
      metadata: [{ key: 'owner', value: 'lc' }],
    };
    await context.agent().send(
      new UpdatePromptCommand({
        promptIdentifier: id,
        name,
        customerEncryptionKeyArn: kmsKeyArn,
        defaultVariant: variant.name,
        variants: [variant],
      }),
    );

    // Act
    await send(`/${id}`, 'PATCH', {
      description: 'New',
      settings: { ...NO_SETTINGS, maxTokens: 50 },
    });

    // Assert
    const stored = await context.agent().send(new GetPromptCommand({ promptIdentifier: id }));
    expect(stored).toMatchObject({
      description: 'New',
      customerEncryptionKeyArn: kmsKeyArn,
      defaultVariant: variant.name,
      variants: [{ ...variant, inferenceConfiguration: { text: { maxTokens: 50 } } }],
    });
  });

  it('should refuse messages that were changed elsewhere, and save them on the second try', async () => {
    // Arrange
    const { id } = await createPrompt();
    const template = (text: string) => ({ system: '', messages: [{ role: 'user', text }] });
    await send(`/${id}`, 'PATCH', { template: template('Elsewhere') });

    // Act
    const refused = await send(`/${id}`, 'PATCH', {
      template: template('Mine'),
      loaded: { template: null },
    });
    const saved = await send<{ prompt: PromptDto }>(`/${id}`, 'PATCH', {
      template: template('Mine'),
      loaded: { template: template('Elsewhere') },
    });

    // Assert
    expect(refused.status).toBe(HTTP_CONFLICT);
    expect(saved.body.prompt.template?.messages).toEqual([{ role: 'user', text: 'Mine' }]);
  });

  it('should refuse stop sequences when the model or a stop sequence changed elsewhere', async () => {
    // Arrange
    const { id } = await createPrompt();
    const opened = { ...NO_SETTINGS, modelId: MODEL_ID, stopSequences: ['END'] };
    await send(`/${id}`, 'PATCH', {
      template: { system: '', messages: [{ role: 'user', text: 'Hello' }] },
      settings: { ...opened, stopSequences: ['END', 'THEIRS'] },
    });
    const desired = { ...opened, stopSequences: ['END', 'MINE'] };

    // Act
    const refused = await send(`/${id}`, 'PATCH', {
      settings: desired,
      loaded: { settings: opened },
    });
    const unchanged = await send<{ prompt: PromptDto }>(`/${id}`);
    const saved = await send<{ prompt: PromptDto }>(`/${id}`, 'PATCH', { settings: desired });

    // Assert
    expect(refused.status).toBe(HTTP_CONFLICT);
    expect(unchanged.body.prompt.stopSequences).toEqual(['END', 'THEIRS']);
    expect(saved.body.prompt.stopSequences).toEqual(['END', 'MINE']);
  });

  it('should keep the cache point of a text prompt and refuse a system prompt for it', async () => {
    // Arrange
    const { id, name } = await createPrompt();
    const cachePoint = { type: 'default' as const };
    await context.agent().send(
      new UpdatePromptCommand({
        promptIdentifier: id,
        name,
        defaultVariant: 'one',
        variants: [
          {
            name: 'one',
            templateType: 'TEXT',
            templateConfiguration: { text: { text: 'Hello', cachePoint } },
          },
        ],
      }),
    );
    const template = { system: '', messages: [{ role: 'user', text: 'Hello again' }] };

    // Act
    const refused = await send(`/${id}`, 'PATCH', { template: { ...template, system: 'Short' } });
    const saved = await send(`/${id}`, 'PATCH', { template });

    // Assert
    expect([refused.status, saved.status]).toEqual([HTTP_BAD_REQUEST, 200]);
    const stored = await context.agent().send(new GetPromptCommand({ promptIdentifier: id }));
    expect(stored.variants?.[0]?.templateConfiguration?.text).toMatchObject({
      text: 'Hello again',
      cachePoint,
    });
  });

  it('should keep a tag that was added elsewhere', async () => {
    // Arrange
    const { id } = await createPrompt({ tags: { team: 'lc' } });
    await send(`/${id}/tags`, 'PUT', { tags: { team: 'lc', added: 'yes' } });

    // Act
    const { status } = await send(`/${id}/tags`, 'PUT', {
      tags: { team: 'new' },
      loaded: { team: 'lc' },
    });

    // Assert
    expect(status).toBe(HTTP_NO_CONTENT);
    expect((await send(`/${id}/tags`)).body).toEqual({ tags: { team: 'new', added: 'yes' } });
  });
});
