import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import {
  EmulatorConnection,
  EmulatorUnreachableError,
  parseCredentialsFile,
} from './connection.js';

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

describe('parseCredentialsFile', () => {
  it('should read the key pair from the default profile', () => {
    const content =
      '[default]\r\naws_access_key_id = AKIAEXAMPLE\r\naws_secret_access_key = abc=\r\n';

    const credentials = parseCredentialsFile(content);

    expect(credentials).toEqual({ accessKeyId: 'AKIAEXAMPLE', secretAccessKey: 'abc=' });
  });

  it('should fail when the secret key is missing', () => {
    const content = '[default]\naws_access_key_id = AKIAEXAMPLE\n';

    expect(() => parseCredentialsFile(content)).toThrow(EmulatorUnreachableError);
  });
});

describe('EmulatorConnection', () => {
  let emulatorDirectory: string;
  let connection: EmulatorConnection;

  beforeEach(() => {
    emulatorDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'playground-'));
    connection = new EmulatorConnection(loadConfig({ EMULATOR_DIR: emulatorDirectory }));
  });

  afterEach(() => {
    fs.rmSync(emulatorDirectory, { recursive: true, force: true });
  });

  it('should fail with EmulatorUnreachableError when the emulator is not running', () => {
    expect(() => connection.getSession()).toThrow(EmulatorUnreachableError);
  });

  it('should load the credentials the emulator wrote', () => {
    const sessionDirectory = path.join(emulatorDirectory, EMULATOR_PORT);
    writeSessionFiles(sessionDirectory, 'FIRSTKEY', new Date('2026-01-01T00:00:00Z'));

    const session = connection.getSession();

    expect(session.credentials.accessKeyId).toBe('FIRSTKEY');
  });

  it('should pick up new credentials after the emulator restarts', () => {
    const sessionDirectory = path.join(emulatorDirectory, EMULATOR_PORT);
    writeSessionFiles(sessionDirectory, 'FIRSTKEY', new Date('2026-01-01T00:00:00Z'));
    const firstSession = connection.getSession();
    writeSessionFiles(sessionDirectory, 'SECONDKEY', new Date('2026-01-02T00:00:00Z'));

    const secondSession = connection.getSession();

    expect(secondSession.credentials.accessKeyId).toBe('SECONDKEY');
    expect(secondSession.version).not.toBe(firstSession.version);
  });
});
