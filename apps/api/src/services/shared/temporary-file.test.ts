import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { spoolToTemporaryFile, UploadTooLargeError } from './temporary-file.js';

function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

describe('spoolToTemporaryFile', () => {
  it('should write the body to the named file and report its size', async () => {
    // Arrange
    const body = streamOf('hello ', 'world');

    // Act
    const spooled = await spoolToTemporaryFile(body, {
      directoryPrefix: 'playground-test-',
      fileName: 'upload.bin',
    });

    // Assert
    try {
      expect(path.basename(spooled.archivePath)).toBe('upload.bin');
      expect(await readFile(spooled.archivePath, 'utf8')).toBe('hello world');
      expect(spooled.size).toBe(11);
    } finally {
      await spooled.cleanUp();
    }
    expect(existsSync(spooled.archivePath)).toBe(false);
  });

  it('should refuse a body larger than maxBytes', async () => {
    // Arrange
    const body = streamOf('12345', '67890');

    // Act
    const spooling = spoolToTemporaryFile(body, {
      directoryPrefix: 'playground-test-',
      fileName: 'upload.bin',
      maxBytes: 8,
    });

    // Assert
    await expect(spooling).rejects.toBeInstanceOf(UploadTooLargeError);
  });
});
