import { Readable } from 'node:stream';
import { LambdaWebClient, type LambdaWebClientConfig } from '@aws-sdk/client-lambda-web';

/** `"createdAt": 1766043714.325`, the epoch seconds the emulator writes for timestamps. */
const EPOCH_TIMESTAMP_PATTERN = /"(createdAt|updatedAt|lastModified)":\s*(\d+(?:\.\d+)?)/g;
const MS_PER_SECOND = 1000;

/** The parts of a deserialize-step middleware this file uses. */
type NextHandler = (args: unknown) => Promise<{ response: unknown }>;
type StackMiddleware = Parameters<LambdaWebClient['middlewareStack']['addRelativeTo']>[0];

interface ResponseWithBody {
  body: unknown;
  headers: Record<string, string>;
}

function hasBody(response: unknown): response is ResponseWithBody {
  return typeof response === 'object' && response !== null && 'body' in response;
}

/** Rewrites epoch timestamps as the ISO text the SDK's parser expects. */
export function toIsoTimestamps(json: string): string {
  return json.replace(EPOCH_TIMESTAMP_PATTERN, (_match, key: string, seconds: string) => {
    const iso = new Date(Number(seconds) * MS_PER_SECOND).toISOString();
    return `"${key}":"${iso}"`;
  });
}

async function readAll(body: unknown): Promise<string> {
  if (typeof body === 'string') return body;
  if (body instanceof Uint8Array) return Buffer.from(body).toString('utf8');
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * The Web Functions client. The emulator answers timestamps as epoch numbers, which the SDK
 * refuses ("RFC-3339 date-times must be expressed as strings"), so the raw answer is rewritten
 * before the SDK parses it.
 */
export function createWebClient(config: LambdaWebClientConfig): LambdaWebClient {
  const client = new LambdaWebClient(config);
  const rewriteTimestamps = (next: NextHandler) => async (args: unknown) => {
    const result = await next(args);
    const { response } = result;
    if (hasBody(response) && response.body) {
      const text = toIsoTimestamps(await readAll(response.body));
      response.body = Readable.from([Buffer.from(text)]);
      delete response.headers['content-length'];
    }
    return result;
  };
  client.middlewareStack.addRelativeTo(
    // The stack's middleware type is a union of every step's, which a plain function cannot name
    rewriteTimestamps as unknown as StackMiddleware,
    { relation: 'after', toMiddleware: 'deserializerMiddleware', name: 'playgroundIsoTimestamps' },
  );
  return client;
}
