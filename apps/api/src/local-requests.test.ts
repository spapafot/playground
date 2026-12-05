import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

describe('local requests only', () => {
  let emulatorDirectory: string;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    emulatorDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'playground-'));
    app = createApp(loadConfig({ EMULATOR_DIR: emulatorDirectory }));
  });

  afterEach(() => {
    fs.rmSync(emulatorDirectory, { recursive: true, force: true });
  });

  describe('when the request comes from this machine', () => {
    it.each(['http://localhost:8787', 'http://127.0.0.1:8787', 'http://[::1]:8787'])(
      'should answer a request to %s',
      async (origin) => {
        const response = await app.request(`${origin}/api/health`);

        expect(response.status).toBe(200);
      },
    );

    it('should answer the Vite dev server, whose Origin port differs from the API', async () => {
      const response = await app.request('http://127.0.0.1:8787/api/health', {
        headers: { Origin: 'http://localhost:5173' },
      });

      expect(response.status).toBe(200);
    });
  });

  describe('when a web page on another site sends the request', () => {
    it('should refuse a host name that is not a loopback one (DNS rebinding)', async () => {
      const response = await app.request('http://attacker.example:8787/api/health');

      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ error: { code: 'NOT_LOCAL_REQUEST' } });
    });

    it('should refuse a cross-site POST before it reaches the route', async () => {
      const response = await app.request('http://127.0.0.1:8787/api/sqs/queues', {
        method: 'POST',
        headers: { Origin: 'https://attacker.example', 'Content-Type': 'text/plain' },
        body: '{"name":"lc-guard"}',
      });

      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ error: { code: 'NOT_LOCAL_REQUEST' } });
    });

    it('should refuse the null Origin of sandboxed frames and file pages', async () => {
      const response = await app.request('http://127.0.0.1:8787/api/health', {
        headers: { Origin: 'null' },
      });

      expect(response.status).toBe(403);
    });
  });

  it('should refuse a foreign host also on routes that do not exist', async () => {
    const response = await app.request('http://attacker.example/api/nope');

    expect(response.status).toBe(403);
  });
});
