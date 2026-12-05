import path from 'node:path';
import { parseArgs } from 'node:util';

const MAX_PORT = 65535;

export class CliUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CliUsageError';
  }
}

export interface CliOptions {
  /** Overrides for the variables loadConfig reads, so a flag beats the environment. */
  environment: Record<string, string>;
  webDirectory: string | undefined;
  showHelp: boolean;
  showVersion: boolean;
}

export function formatUsage(commandName: string): string {
  return [
    `Usage: ${commandName} [options]`,
    '',
    'Serves the Playground console for a running AWS Emulator, on http://127.0.0.1:8787.',
    '',
    'Options:',
    '  -p, --port <port>         Port to serve on (default: API_PORT, else 8787)',
    '      --endpoint <url>      Emulator endpoint (default: EMULATOR_ENDPOINT or AWS_ENDPOINT_URL,',
    '                            else https://127.0.0.1:9297)',
    '      --emulator-dir <dir>  Directory the emulator writes its files to',
    '                            (default: EMULATOR_DIR, else ~/.aws/emulator)',
    '      --web-dir <dir>       Built web app to serve (default: the one in this package)',
    '  -h, --help                Show this help',
    '  -v, --version             Show the version',
  ].join('\n');
}

function parsePort(value: string): string {
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > MAX_PORT) {
    throw new CliUsageError(`--port must be a number from 1 to ${MAX_PORT}.`);
  }
  return value;
}

function parseEndpoint(value: string): string {
  const message = '--endpoint must be an https URL with a port, such as https://127.0.0.1:9297.';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new CliUsageError(message);
  }
  // The emulator serves HTTPS only and keeps its files in a directory named after the port
  if (url.protocol !== 'https:' || url.port === '') throw new CliUsageError(message);
  return value;
}

export function parseCliOptions(argv: string[]): CliOptions {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      strict: true,
      allowPositionals: false,
      options: {
        port: { type: 'string', short: 'p' },
        endpoint: { type: 'string' },
        'emulator-dir': { type: 'string' },
        'web-dir': { type: 'string' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    }));
  } catch (error) {
    throw new CliUsageError(error instanceof Error ? error.message : String(error));
  }

  const environment: Record<string, string> = {};
  if (values.port !== undefined) environment.API_PORT = parsePort(values.port);
  if (values.endpoint !== undefined) environment.EMULATOR_ENDPOINT = parseEndpoint(values.endpoint);
  if (values['emulator-dir'] !== undefined) {
    environment.EMULATOR_DIR = path.resolve(values['emulator-dir']);
  }

  return {
    environment,
    webDirectory: values['web-dir'] === undefined ? undefined : path.resolve(values['web-dir']),
    showHelp: values.help === true,
    showVersion: values.version === true,
  };
}
