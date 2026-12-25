import type { NodeHttpHandler } from '@smithy/node-http-handler';

export interface EmulatorRequest {
  method: 'GET' | 'PUT';
  /** A URL that the emulator handed out, such as a pre-signed upload URL. */
  url: string;
  headers?: Record<string, string>;
  body?: Buffer;
}

export interface EmulatorResponse {
  statusCode: number;
  body: Buffer;
}

type HttpHandlerRequest = Parameters<NodeHttpHandler['handle']>[0];

const REQUEST_TIMEOUT_MS = 30_000;

async function readBody(body: unknown): Promise<Buffer> {
  if (!body || typeof body !== 'object' || !(Symbol.asyncIterator in body)) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

/**
 * A plain request to a URL on the emulator's own host, which only its CA-trusting handler can
 * reach; any other host is refused rather than contacted.
 */
export async function sendToEmulator(
  http: NodeHttpHandler,
  emulatorEndpoint: string,
  { method, url, headers, body }: EmulatorRequest,
): Promise<EmulatorResponse> {
  const target = new URL(url);
  if (target.host !== new URL(emulatorEndpoint).host) {
    throw new Error(`The URL is not on the emulator host: ${target.host}.`);
  }
  // NodeHttpHandler reads these fields only; the class's deprecated clone() is never called
  const request: Omit<HttpHandlerRequest, 'clone'> = {
    method,
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port ? Number(target.port) : undefined,
    path: target.pathname,
    query: Object.fromEntries(target.searchParams),
    headers: {
      host: target.host,
      ...(body ? { 'content-length': String(body.length) } : {}),
      ...headers,
    },
    body,
  };
  const { response } = await http.handle(request as HttpHandlerRequest, {
    requestTimeout: REQUEST_TIMEOUT_MS,
  });
  return { statusCode: response.statusCode, body: await readBody(response.body) };
}

export function isHttpSuccess(statusCode: number): boolean {
  return statusCode >= 200 && statusCode < 300;
}
