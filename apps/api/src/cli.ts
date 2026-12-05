#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { CliUsageError, formatUsage, parseCliOptions } from './cli-options.js';
import { loadConfig } from './config.js';
import { createServer } from './server.js';

// Package layout: dist/cli.js, web/ and package.json side by side
const PACKAGE_FILE = new URL('../package.json', import.meta.url);
const DEFAULT_WEB_DIRECTORY = fileURLToPath(new URL('../web', import.meta.url));
const INDEX_FILE_NAME = 'index.html';

interface PackageInfo {
  name: string;
  version: string;
}

interface HealthBody {
  status: 'connected' | 'disconnected';
  error: string | null;
}

function readPackageInfo(): PackageInfo {
  const { name, version } = JSON.parse(fs.readFileSync(PACKAGE_FILE, 'utf8')) as PackageInfo;
  return { name, version };
}

function exitWithError(message: string): never {
  console.error(message);
  process.exit(1);
}

async function reportEmulatorStatus(server: ReturnType<typeof createServer>): Promise<void> {
  // The same check the console's status shows; the console reconnects by itself later
  const response = await server.request('http://127.0.0.1/api/health');
  const health = (await response.json()) as HealthBody;
  if (health.status === 'connected') {
    console.log('Emulator: connected');
  } else {
    console.warn(`Emulator: not reachable yet (${health.error ?? 'unknown error'})`);
  }
}

function main(): void {
  const packageInfo = readPackageInfo();

  let options;
  try {
    options = parseCliOptions(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof CliUsageError)) throw error;
    exitWithError(`${error.message}\n\n${formatUsage(packageInfo.name)}`);
  }

  if (options.showHelp) {
    console.log(formatUsage(packageInfo.name));
    return;
  }
  if (options.showVersion) {
    console.log(packageInfo.version);
    return;
  }

  const webDirectory = options.webDirectory ?? DEFAULT_WEB_DIRECTORY;
  if (!fs.existsSync(path.join(webDirectory, INDEX_FILE_NAME))) {
    exitWithError(`No built web app in ${webDirectory}. Run "npm run build", or pass --web-dir.`);
  }

  const config = loadConfig({ ...process.env, ...options.environment });
  const server = createServer(config, { webDirectory });

  const httpServer = serve(
    { fetch: server.fetch, port: config.apiPort, hostname: config.apiHost },
    (address) => {
      console.log(`Playground ${packageInfo.version} on http://${config.apiHost}:${address.port}`);
      console.log(`Emulator endpoint: ${config.emulatorEndpoint}`);
      console.log(`Emulator files: ${config.emulatorSessionDirectory}`);
      reportEmulatorStatus(server).catch((error: unknown) => {
        console.warn(`Emulator: status unknown (${String(error)})`);
      });
    },
  );

  httpServer.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') {
      exitWithError(`Port ${config.apiPort} is in use. Choose another with --port.`);
    }
    exitWithError(error.message);
  });
}

main();
