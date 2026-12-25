import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { sessionFiles } from './session-files.js';

describe('sessionFiles', () => {
  it('should name the files of the session with forward slashes', () => {
    const files = sessionFiles(path.join('My Files', 'emulator', '9297'));

    expect(files).toEqual({
      configFile: 'My Files/emulator/9297/config',
      credentialsFile: 'My Files/emulator/9297/emulator_credentials',
      caFile: 'My Files/emulator/9297/ca.pem',
    });
  });
});
