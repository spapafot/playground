import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CliUsageError, parseCliOptions } from './cli-options.js';

describe('parseCliOptions', () => {
  it('should override nothing when no option is given', () => {
    const options = parseCliOptions([]);

    expect(options).toEqual({
      environment: {},
      webDirectory: undefined,
      showHelp: false,
      showVersion: false,
    });
  });

  it('should map the flags onto the variables loadConfig reads', () => {
    const options = parseCliOptions([
      '--port',
      '8790',
      '--endpoint',
      'https://127.0.0.1:9397',
      '--emulator-dir',
      'emulator-files',
    ]);

    expect(options.environment).toEqual({
      API_PORT: '8790',
      EMULATOR_ENDPOINT: 'https://127.0.0.1:9397',
      EMULATOR_DIR: path.resolve('emulator-files'),
    });
  });

  it('should resolve the web directory against the current directory', () => {
    const options = parseCliOptions(['--web-dir', 'apps/web/dist']);

    expect(options.webDirectory).toBe(path.resolve('apps/web/dist'));
  });

  it('should accept the short help and version flags', () => {
    const options = parseCliOptions(['-h', '-v']);

    expect(options.showHelp).toBe(true);
    expect(options.showVersion).toBe(true);
  });

  describe('when an option is wrong', () => {
    it.each([['--port', '0'], ['--port', '70000'], ['--port', '80a'], ['--unknown'], ['extra']])(
      'should fail with a usage error for %s %s',
      (...argv) => {
        expect(() => parseCliOptions(argv.filter(Boolean))).toThrow(CliUsageError);
      },
    );

    it.each(['http://127.0.0.1:9297', 'https://127.0.0.1', 'not a url'])(
      'should refuse the endpoint %s',
      (endpoint) => {
        expect(() => parseCliOptions(['--endpoint', endpoint])).toThrow(
          '--endpoint must be an https URL with a port',
        );
      },
    );
  });
});
