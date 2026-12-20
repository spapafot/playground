import { randomBytes } from 'node:crypto';
import https from 'node:https';
import type { Socket } from 'node:net';

const TEXT_FRAME = 0x81;
const MASK_BIT = 0x80;
const MASK_LENGTH = 4;
const SHORT_LENGTH_LIMIT = 126;
const EXTENDED_LENGTH_MARKER = 126;
const EXTENDED_LENGTH_BYTES = 2;
const HANDSHAKE_KEY_BYTES = 16;
const LENGTH_BITS = 0x7f;
const OPCODE_BITS = 0x0f;
const TEXT_OPCODE = 0x1;

/** One masked client text frame; test messages stay under 64 KiB. */
function encodeTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  const mask = randomBytes(MASK_LENGTH);
  const header =
    payload.length < SHORT_LENGTH_LIMIT
      ? Buffer.from([TEXT_FRAME, MASK_BIT | payload.length])
      : Buffer.from([TEXT_FRAME, MASK_BIT | EXTENDED_LENGTH_MARKER, 0, 0]);
  if (payload.length >= SHORT_LENGTH_LIMIT) header.writeUInt16BE(payload.length, 2);
  const masked = payload.map((byte, index) => byte ^ (mask[index % MASK_LENGTH] ?? 0));
  return Buffer.concat([header, mask, masked]);
}

/** The first complete unmasked text frame in the buffer, if there is one. */
function decodeTextFrame(buffer: Buffer): string | null {
  if (buffer.length < 2) return null;
  const opcode = (buffer[0] ?? 0) & OPCODE_BITS;
  let length = (buffer[1] ?? 0) & LENGTH_BITS;
  let offset = 2;
  if (length === EXTENDED_LENGTH_MARKER) {
    if (buffer.length < offset + EXTENDED_LENGTH_BYTES) return null;
    length = buffer.readUInt16BE(offset);
    offset += EXTENDED_LENGTH_BYTES;
  }
  if (opcode !== TEXT_OPCODE || buffer.length < offset + length) return null;
  return buffer.subarray(offset, offset + length).toString('utf8');
}

/**
 * Connects to a deployed WebSocket API, sends one message and returns the first answer, or null
 * when none comes in time (a one-way route). Node's own WebSocket cannot trust the emulator CA,
 * so the handshake goes through https with the emulator's agent.
 */
export function exchangeWebSocketMessage(
  url: string,
  message: string,
  agent: https.Agent,
  timeoutMs: number,
  headers: Record<string, string> = {},
): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const request = https.request(url.replace(/^wss:/, 'https:'), {
      agent,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': randomBytes(HANDSHAKE_KEY_BYTES).toString('base64'),
        ...headers,
      },
    });
    request.on('response', (response) =>
      reject(new Error(`WebSocket handshake answered ${response.statusCode}`)),
    );
    request.on('upgrade', (_response, socket: Socket) => {
      let received = Buffer.alloc(0);
      const timer = setTimeout(() => {
        socket.destroy();
        resolve(null);
      }, timeoutMs);
      socket.on('data', (chunk: Buffer) => {
        received = Buffer.concat([received, chunk]);
        const text = decodeTextFrame(received);
        if (text === null) return;
        clearTimeout(timer);
        socket.destroy();
        resolve(text);
      });
      socket.write(encodeTextFrame(message));
    });
    request.on('error', reject);
    request.end();
  });
}
