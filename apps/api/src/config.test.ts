import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig', () => {
  describe('when nothing is set', () => {
    it('should use the emulator files in ~/.aws/emulator for the default port', () => {
      const config = loadConfig({});

      expect(config.emulatorEndpoint).toBe('https://127.0.0.1:9297');
      expect(config.emulatorSessionDirectory).toBe(
        path.join(os.homedir(), '.aws', 'emulator', '9297'),
      );
    });
  });

  describe('when the shell is set up for the emulator', () => {
    it('should use AWS_ENDPOINT_URL and its port', () => {
      const config = loadConfig({ AWS_ENDPOINT_URL: 'https://127.0.0.1:9397' });

      expect(config.emulatorEndpoint).toBe('https://127.0.0.1:9397');
      expect(config.emulatorSessionDirectory).toBe(
        path.join(os.homedir(), '.aws', 'emulator', '9397'),
      );
    });

    it('should prefer EMULATOR_ENDPOINT over AWS_ENDPOINT_URL', () => {
      const config = loadConfig({
        EMULATOR_ENDPOINT: 'https://127.0.0.1:9298',
        AWS_ENDPOINT_URL: 'https://127.0.0.1:9397',
      });

      expect(config.emulatorEndpoint).toBe('https://127.0.0.1:9298');
    });
  });

  it('should read the session files from EMULATOR_DIR when it is set', () => {
    const emulatorDirectory = path.join(os.tmpdir(), 'emulator-files');

    const config = loadConfig({ EMULATOR_DIR: emulatorDirectory });

    expect(config.emulatorSessionDirectory).toBe(path.join(emulatorDirectory, '9297'));
  });
});
