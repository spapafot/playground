import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';
import { createServer } from './server.js';

const INDEX_HTML = '<!doctype html><title>Playground</title>';
const SCRIPT = 'console.log(1);';
const NAVIGATION_HEADERS = { Accept: 'text/html,application/xhtml+xml' };

describe('createServer', () => {
  let temporaryDirectory: string;
  let server: ReturnType<typeof createServer>;

  beforeEach(() => {
    temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'playground-server-'));
    const webDirectory = path.join(temporaryDirectory, 'web');
    fs.mkdirSync(path.join(webDirectory, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(webDirectory, 'index.html'), INDEX_HTML);
    fs.writeFileSync(path.join(webDirectory, 'assets', 'app.js'), SCRIPT);
    const config = loadConfig({ EMULATOR_DIR: path.join(temporaryDirectory, 'emulator') });
    server = createServer(config, { webDirectory });
  });

  afterEach(() => {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  });

  describe('when the browser loads a page', () => {
    it('should serve index.html at the root without letting it be cached', async () => {
      const response = await server.request('/', { headers: NAVIGATION_HEADERS });

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-cache');
      expect(await response.text()).toBe(INDEX_HTML);
    });

    it.each(['/sqs/queues', '/apigateway/apis', '/s3/buckets/my.bucket'])(
      'should serve index.html for the client-side route %s',
      async (route) => {
        const response = await server.request(route, { headers: NAVIGATION_HEADERS });

        expect(response.status).toBe(200);
        expect(response.headers.get('cache-control')).toBe('no-cache');
        expect(await response.text()).toBe(INDEX_HTML);
      },
    );
  });

  describe('when the page loads its files', () => {
    it('should serve a built file', async () => {
      const response = await server.request('/assets/app.js');

      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBeNull();
      expect(await response.text()).toBe(SCRIPT);
    });

    it('should answer 404 for a missing file instead of index.html', async () => {
      const response = await server.request('/assets/missing.js');

      expect(response.status).toBe(404);
    });
  });

  describe('when the page calls the API', () => {
    it('should answer an API route', async () => {
      const response = await server.request('/api/health');

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ status: 'disconnected' });
    });

    it('should answer the API JSON 404 for an unknown API route, even for a navigation', async () => {
      const response = await server.request('/api/nope', { headers: NAVIGATION_HEADERS });

      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: 'NotFound' } });
    });

    it('should keep refusing requests to a host name that is not a loopback one', async () => {
      const response = await server.request('http://attacker.example/api/health');

      expect(response.status).toBe(403);
    });
  });
});
