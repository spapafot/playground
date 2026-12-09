import { EventEmitter } from 'node:events';
import type { IncomingHttpHeaders, IncomingMessage } from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from './config.js';
import type { EmulatorConnection } from './emulator/connection.js';
import { hostedSites, parseSiteHost, siteUrlFor } from './hosted-sites.js';
import { createServer } from './server.js';

const SITE_HOST = 'staging.d1a2b3c4.localhost:8787';
const config = loadConfig({
  EMULATOR_DIR: path.join(os.tmpdir(), 'playground-hosted-sites-missing'),
});

interface EmulatorAnswer {
  status: number;
  headers?: IncomingHttpHeaders;
  body?: string;
}

interface SentRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
}

/** Replaces the HTTPS call to the emulator; returns what the proxy sent. */
function answerFromEmulator(answer: EmulatorAnswer): SentRequest[] {
  const sent: SentRequest[] = [];
  vi.spyOn(https, 'request').mockImplementation(((
    target: URL,
    options: https.RequestOptions,
    onResponse: (response: IncomingMessage) => void,
  ) => {
    sent.push({
      url: target.toString(),
      method: options.method ?? 'GET',
      headers: options.headers as Record<string, string>,
    });
    const request = Object.assign(new EventEmitter(), {
      end: () => {
        const response = Object.assign(new PassThrough(), {
          statusCode: answer.status,
          headers: answer.headers ?? {},
        });
        response.end(answer.body ?? '');
        onResponse(response as unknown as IncomingMessage);
      },
      destroy: () => undefined,
    });
    return request;
  }) as unknown as typeof https.request);
  return sent;
}

function siteApp(): Hono {
  const connection = {
    getSession: () => ({ httpsAgent: new https.Agent() }),
  } as unknown as EmulatorConnection;
  const app = new Hono();
  app.use('*', hostedSites(config, connection));
  app.get('*', (context) => context.text('not a site'));
  return app;
}

describe('parseSiteHost', () => {
  it('should read the display name and app ID of a site host', () => {
    expect(parseSiteHost('Staging.D1A2B3C4.localhost:8787')).toEqual({
      appId: 'd1a2b3c4',
      displayName: 'staging',
    });
  });

  it.each([
    'localhost:8787',
    '127.0.0.1:8787',
    'd1a2b3c4.localhost:8787',
    'a.staging.d1a2b3c4.localhost:8787',
    'staging.d1a2b3c4.example.com',
    'stag_ing.d1a2b3c4.localhost',
    '-staging.d1a2b3c4.localhost',
    undefined,
  ])('should not treat %s as a site host', (host) => {
    expect(parseSiteHost(host)).toBeNull();
  });
});

describe('siteUrlFor', () => {
  it('should build the site host from the display name, app ID and API port', () => {
    expect(siteUrlFor(8787, 'd1a2b3c4', 'Feature-X')).toBe(
      'http://feature-x.d1a2b3c4.localhost:8787/',
    );
  });

  it.each(['a'.repeat(64), 'fix+1', '-main'])(
    'should give no site URL when the display name %s cannot be a host label',
    (displayName) => {
      expect(siteUrlFor(8787, 'd1a2b3c4', displayName)).toBeNull();
    },
  );
});

describe('hostedSites', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should answer a site host from the branch path on the emulator', async () => {
    // Arrange
    const sent = answerFromEmulator({
      status: 200,
      headers: { 'content-type': 'text/javascript', 'x-custom': 'yes', connection: 'close' },
      body: 'console.log(1);',
    });

    // Act
    const response = await siteApp().request('/assets/index.js?v=2', {
      headers: { Host: SITE_HOST, Authorization: 'Basic dXNlcjpwYXNz', 'X-Other': 'dropped' },
    });

    // Assert
    expect(sent).toEqual([
      {
        url: 'https://127.0.0.1:9297/_aws/amplify/d1a2b3c4/staging/assets/index.js?v=2',
        method: 'GET',
        headers: { authorization: 'Basic dXNlcjpwYXNz' },
      },
    ]);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('console.log(1);');
    expect(response.headers.get('content-type')).toBe('text/javascript');
    expect(response.headers.get('x-custom')).toBe('yes');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('connection')).toBeNull();
  });

  it('should pass on the basic authorization challenge', async () => {
    // Arrange
    answerFromEmulator({
      status: 401,
      headers: { 'www-authenticate': 'Basic realm="Amplify Hosting"' },
      body: '{"message":"This site requires basic authorization credentials"}',
    });

    // Act
    const response = await siteApp().request('/', { headers: { Host: SITE_HOST } });

    // Assert
    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toBe('Basic realm="Amplify Hosting"');
  });

  it.each([
    ['/new', '/new'],
    ['/_aws/amplify/d1a2b3c4/staging/docs/', '/docs/'],
    ['https://127.0.0.1:9297/_aws/amplify/d1a2b3c4/staging/docs/', '/docs/'],
    ['https://example.com/', 'https://example.com/'],
  ])('should keep a redirect to %s on the site as %s', async (location, expected) => {
    // Arrange
    answerFromEmulator({ status: 302, headers: { location } });

    // Act
    const response = await siteApp().request('/start', { headers: { Host: SITE_HOST } });

    // Assert
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(expected);
  });

  it('should refuse methods other than GET and HEAD', async () => {
    const sent = answerFromEmulator({ status: 200 });

    const response = await siteApp().request('/', { method: 'POST', headers: { Host: SITE_HOST } });

    expect(response.status).toBe(405);
    expect(sent).toEqual([]);
  });

  it('should refuse an encoded slash that could leave the branch path', async () => {
    const sent = answerFromEmulator({ status: 200 });

    const response = await siteApp().request('/..%2F..%2Fother/index.html', {
      headers: { Host: SITE_HOST },
    });

    expect(response.status).toBe(400);
    expect(sent).toEqual([]);
  });

  it('should leave other hosts to the next handler', async () => {
    const sent = answerFromEmulator({ status: 200 });

    const response = await siteApp().request('/', { headers: { Host: 'localhost:8787' } });

    expect(await response.text()).toBe('not a site');
    expect(sent).toEqual([]);
  });
});

describe('site hosts on the packaged server', () => {
  it.each(['/api/health', '/'])(
    'should answer %s on a site host from the site, never from Playground',
    async (route) => {
      // Arrange: no emulator session exists, so the site cannot be reached
      const server = createServer(config, { webDirectory: os.tmpdir() });

      // Act
      const response = await server.request(route, {
        headers: { Host: SITE_HOST, Accept: 'text/html' },
      });

      // Assert
      expect(response.status).toBe(502);
      expect(response.headers.get('content-type')).toContain('text/plain');
    },
  );
});
