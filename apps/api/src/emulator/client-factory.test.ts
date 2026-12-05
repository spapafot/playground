import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { ClientFactory } from './client-factory.js';
import { EmulatorConnection } from './connection.js';

const EMULATOR_PORT = '9297';

function writeSessionFiles(sessionDirectory: string, accessKeyId: string, modifiedAt: Date) {
  fs.mkdirSync(sessionDirectory, { recursive: true });
  const credentialsPath = path.join(sessionDirectory, 'emulator_credentials');
  fs.writeFileSync(
    credentialsPath,
    `[default]\naws_access_key_id = ${accessKeyId}\naws_secret_access_key = secret\n`,
  );
  fs.writeFileSync(path.join(sessionDirectory, 'ca.pem'), '');
  fs.utimesSync(credentialsPath, modifiedAt, modifiedAt);
}

describe('ClientFactory.provider', () => {
  let emulatorDirectory: string;
  let sessionDirectory: string;
  let clients: ClientFactory;

  beforeEach(() => {
    emulatorDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'playground-'));
    sessionDirectory = path.join(emulatorDirectory, EMULATOR_PORT);
    const config = loadConfig({ EMULATOR_DIR: emulatorDirectory });
    clients = new ClientFactory(config, new EmulatorConnection(config));
  });

  afterEach(() => {
    fs.rmSync(emulatorDirectory, { recursive: true, force: true });
  });

  it('should return the same client while the emulator session is unchanged', () => {
    writeSessionFiles(sessionDirectory, 'FIRSTKEY', new Date('2026-01-01T00:00:00Z'));
    const getClient = clients.provider('test', (baseConfig) => ({ baseConfig }));

    const firstClient = getClient();
    const secondClient = getClient();

    expect(secondClient).toBe(firstClient);
    expect(firstClient.baseConfig).toMatchObject({
      endpoint: 'https://127.0.0.1:9297',
      region: 'us-east-1',
      credentials: { accessKeyId: 'FIRSTKEY' },
      disableHostPrefix: true,
    });
  });

  it('should build a new client with new credentials after the emulator restarts', () => {
    writeSessionFiles(sessionDirectory, 'FIRSTKEY', new Date('2026-01-01T00:00:00Z'));
    const getClient = clients.provider('test', (baseConfig) => ({ baseConfig }));
    const firstClient = getClient();
    writeSessionFiles(sessionDirectory, 'SECONDKEY', new Date('2026-01-02T00:00:00Z'));

    const secondClient = getClient();

    expect(secondClient).not.toBe(firstClient);
    expect(secondClient.baseConfig.credentials.accessKeyId).toBe('SECONDKEY');
  });

  it('should reject a second provider with the same key', () => {
    clients.provider('test', () => ({}));

    expect(() => clients.provider('test', () => ({}))).toThrow('already exists');
  });
});
