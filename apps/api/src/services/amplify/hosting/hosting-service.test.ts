import { AmplifyClient, GetAppCommand, UpdateAppCommand } from '@aws-sdk/client-amplify';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AppDto } from '../amplify-mappers.js';
import { callRoute, createTestApp } from '../amplify-test-utils.js';
import { createHostingRoutes } from './routes.js';

const APP_ID = 'd1a2b3c4';
const STORED_HEADERS = JSON.stringify([
  { pattern: '**/*', headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }] },
]);
const RENDERED_HEADERS =
  "customHeaders:\n  - pattern: '**/*'\n    headers:\n      - key: 'X-Frame-Options'\n" +
  "        value: 'SAMEORIGIN'\n";
const amplifyMock = mockClient(AmplifyClient);

interface Body {
  app?: AppDto;
  customHeaders?: string;
  error?: { code: string; message: string };
}

function call(path: string, method = 'GET', body?: unknown) {
  return callRoute<Body>(
    createTestApp(createHostingRoutes),
    `/apps/${APP_ID}${path}`,
    method,
    body,
  );
}

beforeEach(() => {
  amplifyMock.reset();
});

describe('Amplify custom headers, cache and rewrite routes', () => {
  it('should answer the stored custom headers as customHttp.yml', async () => {
    amplifyMock
      .on(GetAppCommand)
      .resolves({ app: { appId: APP_ID, customHeaders: STORED_HEADERS } as never });

    const { status, body } = await call('/custom-headers');

    expect(status).toBe(200);
    expect(body?.customHeaders).toBe(RENDERED_HEADERS);
  });

  it('should save the YAML as given and answer it as the app now holds it', async () => {
    // Arrange
    const yaml =
      'customHeaders:\n  - pattern: "**/*"\n    headers:\n      - key: X-Frame-Options\n';
    amplifyMock
      .on(UpdateAppCommand)
      .resolves({ app: { appId: APP_ID, customHeaders: STORED_HEADERS } as never });

    // Act
    const { status, body } = await call('/custom-headers', 'PUT', { customHeaders: yaml });

    // Assert
    expect(status).toBe(200);
    expect(amplifyMock.commandCalls(UpdateAppCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      customHeaders: yaml,
    });
    expect(body?.customHeaders).toBe(RENDERED_HEADERS);
  });

  it('should tell when the stored headers are no list of rules', async () => {
    // Arrange
    amplifyMock
      .on(UpdateAppCommand)
      .resolves({ app: { appId: APP_ID, customHeaders: 'customHeaders: [' } as never });

    // Act
    const { status, body } = await call('/custom-headers', 'PUT', {
      customHeaders: 'customHeaders: [',
    });

    // Assert
    expect(status).toBe(200);
    expect(body).toEqual({ customHeaders: 'customHeaders: [', isReadable: false });
  });

  it('should refuse to replace custom headers that changed since the page was opened', async () => {
    // Arrange
    amplifyMock
      .on(GetAppCommand)
      .resolves({ app: { appId: APP_ID, customHeaders: STORED_HEADERS } as never });
    amplifyMock.on(UpdateAppCommand).resolves({ app: { appId: APP_ID } as never });
    const save = (customHeaders: string) =>
      call('/custom-headers', 'PUT', { customHeaders: '', loaded: { customHeaders } });

    // Act
    const outdated = await save('');
    const current = await save(RENDERED_HEADERS);

    // Assert
    expect(outdated.status).toBe(409);
    expect(outdated.body?.error?.code).toBe('ChangedSinceOpened');
    expect(current.status).toBe(200);
    expect(amplifyMock.commandCalls(UpdateAppCommand)).toHaveLength(1);
  });

  it('should save the cache key setting', async () => {
    amplifyMock.on(UpdateAppCommand).resolves({
      app: { appId: APP_ID, cacheConfig: { type: 'AMPLIFY_MANAGED' } } as never,
    });

    const { status, body } = await call('/cache', 'PUT', { cacheConfigType: 'AMPLIFY_MANAGED' });

    expect(status).toBe(200);
    expect(body?.app?.cacheConfigType).toBe('AMPLIFY_MANAGED');
    expect(amplifyMock.commandCalls(UpdateAppCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      cacheConfig: { type: 'AMPLIFY_MANAGED' },
    });
  });

  it('should refuse a cache config type the console does not offer', async () => {
    const { status } = await call('/cache', 'PUT', { cacheConfigType: 'NONE' });

    expect(status).toBe(400);
  });

  it('should replace the rewrite rules in order and leave out empty conditions', async () => {
    // Arrange
    amplifyMock.on(UpdateAppCommand).resolves({ app: { appId: APP_ID } as never });

    // Act
    const { status } = await call('/custom-rules', 'PUT', {
      customRules: [
        { source: '/old', target: '/new', status: '301', condition: '' },
        { source: '/us', target: '/us.html', status: '200', condition: '<US>' },
        { source: '/<*>', target: '/index.html', status: '404-200', condition: null },
      ],
    });

    // Assert
    expect(status).toBe(200);
    expect(amplifyMock.commandCalls(UpdateAppCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      customRules: [
        { source: '/old', target: '/new', status: '301' },
        { source: '/us', target: '/us.html', status: '200', condition: '<US>' },
        { source: '/<*>', target: '/index.html', status: '404-200' },
      ],
    });
  });

  it('should keep a stored rule without a status, and refuse to replace newer rules', async () => {
    // Arrange
    const stored = { source: '/a', target: '/b' };
    const loadedRule = { ...stored, status: null, condition: null };
    const added = { source: '/new', target: '/c', status: '301' };
    amplifyMock
      .on(GetAppCommand)
      .resolves({ app: { appId: APP_ID, customRules: [stored] } as never });
    amplifyMock.on(UpdateAppCommand).resolves({ app: { appId: APP_ID } as never });
    const save = (customRules: unknown[]) =>
      call('/custom-rules', 'PUT', {
        customRules: [added, loadedRule],
        loaded: { customRules },
      });

    // Act
    const saved = await save([loadedRule]);
    const outdated = await save([loadedRule, { ...loadedRule, source: '/gone' }]);

    // Assert
    expect(saved.status).toBe(200);
    expect(outdated.status).toBe(409);
    const updates = amplifyMock.commandCalls(UpdateAppCommand);
    expect(updates.map((update) => update.args[0].input.customRules)).toEqual([[added, stored]]);
  });

  it('should refuse a rule status the console does not support', async () => {
    const { status, body } = await call('/custom-rules', 'PUT', {
      customRules: [{ source: '/a', target: '/b', status: '418' }],
    });

    expect(status).toBe(400);
    expect(body?.error?.code).toBe('VALIDATION_ERROR');
    expect(amplifyMock.commandCalls(UpdateAppCommand)).toHaveLength(0);
  });

  it('should refuse an app ID that is not one', async () => {
    const { status } = await callRoute(
      createTestApp(createHostingRoutes),
      '/apps/NOPE/cache',
      'PUT',
      {
        cacheConfigType: 'AMPLIFY_MANAGED',
      },
    );

    expect(status).toBe(400);
  });
});
