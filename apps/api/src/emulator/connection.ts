import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import type { AppConfig } from '../config.js';

const CREDENTIALS_FILE_NAME = 'emulator_credentials';
const CA_FILE_NAME = 'ca.pem';
const HEALTH_PATH = '/__admin/health';
const HEALTH_TIMEOUT_MS = 3000;

export interface EmulatorCredentials {
  accessKeyId: string;
  secretAccessKey: string;
}

export interface EmulatorSession {
  credentials: EmulatorCredentials;
  httpsAgent: https.Agent;
  /** Changes whenever the emulator restarts and regenerates its files. */
  version: number;
}

export class EmulatorUnreachableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmulatorUnreachableError';
  }
}

export function parseCredentialsFile(content: string): EmulatorCredentials {
  const values = new Map<string, string>();
  for (const line of content.split(/\r?\n/)) {
    const separatorIndex = line.indexOf('=');
    if (separatorIndex === -1) continue;
    values.set(line.slice(0, separatorIndex).trim(), line.slice(separatorIndex + 1).trim());
  }

  const accessKeyId = values.get('aws_access_key_id');
  const secretAccessKey = values.get('aws_secret_access_key');
  if (!accessKeyId || !secretAccessKey) {
    throw new EmulatorUnreachableError('The emulator credentials file is incomplete.');
  }
  return { accessKeyId, secretAccessKey };
}

export class EmulatorConnection {
  private session: EmulatorSession | undefined;

  constructor(private readonly config: AppConfig) {}

  /**
   * The emulator creates new credentials and a new CA certificate on every start, so the
   * files are re-read whenever they change instead of once at boot.
   */
  getSession(): EmulatorSession {
    const credentialsPath = path.join(this.config.emulatorSessionDirectory, CREDENTIALS_FILE_NAME);
    const caPath = path.join(this.config.emulatorSessionDirectory, CA_FILE_NAME);

    let version: number;
    try {
      version = fs.statSync(credentialsPath).mtimeMs;
    } catch {
      this.session = undefined;
      throw new EmulatorUnreachableError(
        `No emulator session found in ${this.config.emulatorSessionDirectory}. ` +
          'Start AWS Emulator, or set EMULATOR_DIR to the directory it writes its files to.',
      );
    }

    if (this.session?.version === version) return this.session;

    this.session?.httpsAgent.destroy();
    this.session = {
      credentials: parseCredentialsFile(fs.readFileSync(credentialsPath, 'utf8')),
      httpsAgent: new https.Agent({ ca: fs.readFileSync(caPath), keepAlive: true }),
      version,
    };
    return this.session;
  }

  async checkHealth(): Promise<void> {
    const { httpsAgent } = this.getSession();
    const healthUrl = new URL(HEALTH_PATH, this.config.emulatorEndpoint);

    await new Promise<void>((resolve, reject) => {
      const request = https.get(
        healthUrl,
        { agent: httpsAgent, timeout: HEALTH_TIMEOUT_MS },
        (response) => {
          response.resume();
          if (response.statusCode === 200) {
            resolve();
          } else {
            reject(
              new EmulatorUnreachableError(
                `Emulator health check returned ${response.statusCode}.`,
              ),
            );
          }
        },
      );
      request.on('timeout', () => request.destroy(new Error('Health check timed out.')));
      request.on('error', (error) =>
        reject(new EmulatorUnreachableError(`Cannot reach the emulator: ${error.message}`)),
      );
    });
  }
}
