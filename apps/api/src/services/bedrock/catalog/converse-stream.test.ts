import { once } from 'node:events';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { crc32 } from 'node:zlib';
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { serve, type ServerType } from '@hono/node-server';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestBedrockContext, withApiErrors } from '../bedrock-test-context.js';
import { createCatalogRoutes } from './routes.js';

const HOST = '127.0.0.1';
const PRELUDE_BYTES = 12;
const CRC_BYTES = 4;
const STRING_HEADER = 7;

/** One string header of an AWS event stream message. */
function encodeHeader(name: string, value: string): Buffer {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(value.length);
  return Buffer.concat([
    Buffer.from([name.length]),
    Buffer.from(name),
    Buffer.from([STRING_HEADER]),
    length,
    Buffer.from(value),
  ]);
}

/** A message as Bedrock sends it: prelude, headers, JSON payload, each part with its CRC. */
function encodeMessage(messageHeaders: Record<string, string>, payload: unknown): Buffer {
  const headers = Buffer.concat(
    Object.entries({ ...messageHeaders, ':content-type': 'application/json' }).map(
      ([name, value]) => encodeHeader(name, value),
    ),
  );
  const body = Buffer.from(JSON.stringify(payload));
  const message = Buffer.alloc(PRELUDE_BYTES + headers.length + body.length + CRC_BYTES);
  message.writeUInt32BE(message.length, 0);
  message.writeUInt32BE(headers.length, 4);
  message.writeUInt32BE(crc32(message.subarray(0, 8)), 8);
  headers.copy(message, PRELUDE_BYTES);
  body.copy(message, PRELUDE_BYTES + headers.length);
  const crcOffset = message.length - CRC_BYTES;
  message.writeUInt32BE(crc32(message.subarray(0, crcOffset)), crcOffset);
  return message;
}

function textMessage(text: string): Buffer {
  return encodeMessage(
    { ':message-type': 'event', ':event-type': 'contentBlockDelta' },
    { contentBlockIndex: 0, delta: { text } },
  );
}

function urlOf(server: Server | ServerType): string {
  return `http://${HOST}:${(server.address() as AddressInfo).port}`;
}

/** Real servers on both sides, so that the test sees when a connection closes. */
describe('POST /runtime/converse-stream over HTTP', () => {
  let emulator: Server;
  let api: ServerType;
  let emulatorAnswer: Promise<ServerResponse>;

  beforeEach(async () => {
    emulator = createServer();
    emulatorAnswer = once(emulator, 'request').then(([, response]) => {
      const answer = response as ServerResponse;
      answer.writeHead(200, { 'Content-Type': 'application/vnd.amazon.eventstream' });
      answer.write(textMessage('No language model'));
      return answer;
    });
    emulator.listen(0, HOST);
    await once(emulator, 'listening');
    const client = new BedrockRuntimeClient({
      endpoint: urlOf(emulator),
      region: 'us-east-1',
      credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
      requestHandler: new NodeHttpHandler(),
    });
    const routes = withApiErrors(
      createCatalogRoutes({ ...createTestBedrockContext(), runtime: () => client }),
    );
    api = serve({ fetch: routes.fetch, port: 0, hostname: HOST });
    await once(api, 'listening');
  });

  afterEach(() => {
    emulator.closeAllConnections();
    emulator.close();
    api.close();
  });

  async function openStream(signal?: AbortSignal) {
    const response = await fetch(`${urlOf(api)}/runtime/converse-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modelId: 'model', messages: [{ role: 'user', text: 'Hello' }] }),
      signal,
    });
    const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
    if (!reader) throw new Error('The answer has no body.');
    return reader;
  }

  it('should pass each piece on at once and close the call when the browser goes away', async () => {
    // Arrange
    const browser = new AbortController();
    const reader = await openStream(browser.signal);
    const answer = await emulatorAnswer;
    const first = await reader.read();
    const isClosed = once(answer, 'close');

    // Act
    browser.abort();
    await isClosed;

    // Assert
    expect(first.value).toBe('{"type":"text","text":"No language model"}\n');
    expect(answer.writableEnded).toBe(false);
  });

  it('should end with an error when the reply breaks off, after the text so far', async () => {
    // Arrange
    const reader = await openStream();
    const first = await reader.read();

    // Act
    (await emulatorAnswer).end(
      encodeMessage(
        { ':message-type': 'exception', ':exception-type': 'modelStreamErrorException' },
        { message: 'The model stopped.' },
      ),
    );
    const second = await reader.read();

    // Assert
    expect(first.value).toContain('No language model');
    expect(JSON.parse(second.value ?? '')).toEqual({
      type: 'error',
      error: { code: 'InternalError', message: 'The model stopped.' },
    });
    expect((await reader.read()).done).toBe(true);
  });
});
