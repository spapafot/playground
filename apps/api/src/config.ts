import os from 'node:os';
import path from 'node:path';

const DEFAULT_EMULATOR_ENDPOINT = 'https://127.0.0.1:9297';
const DEFAULT_REGION = 'us-east-1';
const DEFAULT_API_PORT = 8787;
const DEFAULT_API_HOST = '127.0.0.1';

/**
 * Where the emulator writes its per-port credentials and certificate in every official setup
 * (the Linux package and AWS's Docker guide), and where docker-compose.yml mounts it too.
 */
function defaultEmulatorDirectory(): string {
  return path.join(os.homedir(), '.aws', 'emulator');
}

export interface AppConfig {
  emulatorEndpoint: string;
  /** Directory the emulator writes its per-port credentials and CA certificate into. */
  emulatorSessionDirectory: string;
  region: string;
  apiPort: number;
  apiHost: string;
}

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  // AWS_ENDPOINT_URL is what AWS's guide has users export, so a shell set up for the emulator
  // already points Playground at it
  const emulatorEndpoint =
    environment.EMULATOR_ENDPOINT ?? environment.AWS_ENDPOINT_URL ?? DEFAULT_EMULATOR_ENDPOINT;
  const emulatorDirectory = environment.EMULATOR_DIR ?? defaultEmulatorDirectory();
  // The emulator keeps one subdirectory per port it listens on
  const emulatorPort = new URL(emulatorEndpoint).port;

  return {
    emulatorEndpoint,
    emulatorSessionDirectory: path.join(emulatorDirectory, emulatorPort),
    region: environment.EMULATOR_REGION ?? DEFAULT_REGION,
    apiPort: Number(environment.API_PORT ?? DEFAULT_API_PORT),
    apiHost: environment.API_HOST ?? DEFAULT_API_HOST,
  };
}
