import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable, Transform, type TransformCallback } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';

export interface SpoolOptions {
  /** Start of the temporary directory's name, for example "playground-amplify-". */
  directoryPrefix: string;
  fileName: string;
  /** Refuses a body larger than this many bytes with an UploadTooLargeError. */
  maxBytes?: number;
}

export interface SpooledFile {
  archivePath: string;
  /** Size of the written file in bytes. */
  size: number;
  cleanUp: () => Promise<void>;
}

export class UploadTooLargeError extends Error {
  constructor(readonly maxBytes: number) {
    super(`The upload is larger than ${maxBytes} bytes.`);
    this.name = 'UploadTooLargeError';
  }
}

function byteLimit(maxBytes: number | undefined, onByteCount: (count: number) => void): Transform {
  let count = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding: BufferEncoding, callback: TransformCallback) {
      count += chunk.length;
      onByteCount(count);
      if (maxBytes !== undefined && count > maxBytes) {
        callback(new UploadTooLargeError(maxBytes));
        return;
      }
      callback(null, chunk);
    },
  });
}

/** Writes a request body to a private temporary file, for readers that need the whole file. */
export async function spoolToTemporaryFile(
  body: ReadableStream<Uint8Array>,
  options: SpoolOptions,
): Promise<SpooledFile> {
  const directory = await mkdtemp(path.join(os.tmpdir(), options.directoryPrefix));
  const cleanUp = () => rm(directory, { recursive: true, force: true });
  const archivePath = path.join(directory, options.fileName);
  let size = 0;
  try {
    await pipeline(
      Readable.fromWeb(body as NodeReadableStream<Uint8Array>),
      byteLimit(options.maxBytes, (count) => {
        size = count;
      }),
      createWriteStream(archivePath),
    );
  } catch (error) {
    await cleanUp();
    throw error;
  }
  return { archivePath, size, cleanUp };
}
