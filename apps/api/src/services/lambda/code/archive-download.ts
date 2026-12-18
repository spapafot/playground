import https from 'node:https';
import type { AppConfig } from '../../../config.js';
import type { EmulatorConnection } from '../../../emulator/connection.js';
import { MAX_ARCHIVE_BYTES } from './code-archive.js';

const DOWNLOAD_TIMEOUT_MS = 15_000;
const HTTP_OK = 200;

/** An error the API error mapper passes on with this status and name. */
function downloadError(name: string, status: number, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: status } });
}

export class ArchiveTooLargeError extends Error {
  constructor(maxBytes: number) {
    super(`The deployment package is larger than ${maxBytes} bytes.`);
    this.name = 'ArchiveTooLargeError';
  }
}

/**
 * GetFunction returns a presigned Code.Location URL that the emulator serves itself. It is
 * signed by the emulator's own CA, so it is fetched with the session's HTTPS agent, and always
 * from the configured endpoint in case the emulator names another host.
 */
export function createArchiveDownloader(config: AppConfig, connection: EmulatorConnection) {
  return (location: string, maxBytes = MAX_ARCHIVE_BYTES): Promise<Uint8Array> => {
    const source = new URL(location);
    const target = new URL(`${source.pathname}${source.search}`, config.emulatorEndpoint);
    const { httpsAgent } = connection.getSession();

    return new Promise<Uint8Array>((resolve, reject) => {
      const request = https.get(
        target,
        { agent: httpsAgent, timeout: DOWNLOAD_TIMEOUT_MS },
        (response) => {
          if (response.statusCode !== HTTP_OK) {
            response.resume();
            reject(
              downloadError(
                'CodeLocationUnavailable',
                502,
                `The emulator answered ${response.statusCode} for the deployment package.`,
              ),
            );
            return;
          }
          const chunks: Buffer[] = [];
          let receivedBytes = 0;
          response.on('data', (chunk: Buffer) => {
            receivedBytes += chunk.byteLength;
            if (receivedBytes > maxBytes) {
              request.destroy(new ArchiveTooLargeError(maxBytes));
              return;
            }
            chunks.push(chunk);
          });
          response.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
          response.on('error', reject);
        },
      );
      request.on('timeout', () => request.destroy(new Error('The code download timed out.')));
      request.on('error', reject);
    });
  };
}
