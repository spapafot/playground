import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { serviceModules } from './services/index.js';

describe('API when the emulator is not running', () => {
  let emulatorDirectory: string;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    emulatorDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'playground-'));
    app = createApp(loadConfig({ EMULATOR_DIR: emulatorDirectory }));
  });

  afterEach(() => {
    fs.rmSync(emulatorDirectory, { recursive: true, force: true });
  });

  it('should report a disconnected status from the health route', async () => {
    const response = await app.request('/api/health');

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'disconnected',
      accountId: null,
      userArn: null,
      region: 'us-east-1',
      caFile: expect.stringMatching(/\/9297\/ca\.pem$/) as string,
    });
  });

  it('should answer 503 EMULATOR_UNREACHABLE for a resource route', async () => {
    const response = await app.request('/api/s3/buckets');

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: 'EMULATOR_UNREACHABLE' } });
  });

  it('should list services with unknown counts instead of failing', async () => {
    const response = await app.request('/api/services');

    const body = (await response.json()) as { services: { id: string; resourceCount: null }[] };
    expect(body.services.map((service) => service.id)).toEqual(
      serviceModules.map((serviceModule) => serviceModule.id),
    );
    expect(body.services.every((service) => service.resourceCount === null)).toBe(true);
  });

  it('should reject an invalid bucket name before calling the emulator', async () => {
    const response = await app.request('/api/s3/buckets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bad_Name' }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it('should answer 404 for an unknown route', async () => {
    const response = await app.request('/api/unknown');

    expect(response.status).toBe(404);
  });
});
