import { createReadStream } from 'node:fs';
import type { NodeHttpHandler } from '@smithy/node-http-handler';

type EmulatorHttpRequest = Parameters<NodeHttpHandler['handle']>[0];

// A 64 MiB zip over loopback takes well under this
const UPLOAD_TIMEOUT_MS = 120_000;
const DOWNLOAD_TIMEOUT_MS = 30_000;
const HTTP_SUCCESS_MIN = 200;
const HTTP_SUCCESS_MAX = 299;
const MAX_ERROR_BODY_LENGTH = 300;

export interface LocalFile {
  path: string;
  /** Size in bytes, sent as Content-Length. */
  size: number;
}

/**
 * Parses a pre-signed URL the emulator handed out. Such URLs are only fetched with the emulator's
 * CA-trusting handler, so any other origin is refused rather than contacted.
 */
export function toEmulatorUrl(url: string, emulatorEndpoint: string, purpose: string): URL {
  const target = new URL(url);
  if (target.origin !== new URL(emulatorEndpoint).origin) {
    throw new Error(`The ${purpose} is not on the emulator host: ${target.host}.`);
  }
  return target;
}

// NodeHttpHandler reads these fields only; the class's deprecated clone() is never called
function requestFor(
  target: URL,
  method: 'GET' | 'PUT',
  headers: Record<string, string> = {},
  body?: unknown,
): EmulatorHttpRequest {
  const request: Omit<EmulatorHttpRequest, 'clone'> = {
    method,
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port ? Number(target.port) : undefined,
    path: target.pathname,
    query: Object.fromEntries(target.searchParams),
    headers: { host: target.host, ...headers },
    body,
  };
  return request as EmulatorHttpRequest;
}

async function readText(body: unknown): Promise<string> {
  if (!body || typeof body !== 'object' || !(Symbol.asyncIterator in body)) return '';
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

function isSuccess(statusCode: number): boolean {
  return statusCode >= HTTP_SUCCESS_MIN && statusCode <= HTTP_SUCCESS_MAX;
}

function failureDetail(text: string): string {
  return text ? `: ${text.slice(0, MAX_ERROR_BODY_LENGTH)}` : '.';
}

/** PUTs a file to a deployment's upload URL; the emulator needs no header but Content-Length. */
export async function putFileToEmulator(
  http: NodeHttpHandler,
  emulatorEndpoint: string,
  uploadUrl: string,
  file: LocalFile,
): Promise<void> {
  const target = toEmulatorUrl(uploadUrl, emulatorEndpoint, 'deployment upload URL');
  const fileStream = createReadStream(file.path);
  try {
    const request = requestFor(target, 'PUT', { 'content-length': String(file.size) }, fileStream);
    const { response } = await http.handle(request, { requestTimeout: UPLOAD_TIMEOUT_MS });
    const text = await readText(response.body);
    if (!isSuccess(response.statusCode)) {
      throw new Error(`The zip upload answered HTTP ${response.statusCode}${failureDetail(text)}`);
    }
  } finally {
    // A failed request can leave the file open, and Windows then refuses to remove its folder
    fileStream.destroy();
  }
}

/**
 * GETs a text document, such as a job step's log, from a URL on the emulator. The purpose names
 * the document in error messages ("job log", "access log").
 */
export async function getTextFromEmulator(
  http: NodeHttpHandler,
  emulatorEndpoint: string,
  url: string,
  purpose = 'job log',
): Promise<string> {
  const target = toEmulatorUrl(url, emulatorEndpoint, `${purpose} URL`);
  const { response } = await http.handle(requestFor(target, 'GET'), {
    requestTimeout: DOWNLOAD_TIMEOUT_MS,
  });
  const text = await readText(response.body);
  if (!isSuccess(response.statusCode)) {
    throw new Error(`The ${purpose} answered HTTP ${response.statusCode}${failureDetail(text)}`);
  }
  return text;
}

/** Splits a log into lines, without the empty line after a final line break. */
export function splitLogLines(text: string): string[] {
  if (text === '') return [];
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  return lines;
}
