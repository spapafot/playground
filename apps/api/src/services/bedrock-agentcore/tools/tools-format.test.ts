import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import {
  parseS3Uri,
  quoteBundleTimestamps,
  quoteBundleTimestampsMiddleware,
} from './tools-format.js';

async function readText(body: unknown): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array>) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

describe('tools format', () => {
  describe('parseS3Uri', () => {
    it('should split an S3 URI into the bucket and the prefix', () => {
      // Act
      const location = parseS3Uri('s3://lc-recordings/sessions/browser/');

      // Assert
      expect(location).toEqual({ bucket: 'lc-recordings', prefix: 'sessions/browser/' });
    });

    it('should give an empty prefix for a bucket without a path', () => {
      // Act
      const location = parseS3Uri('s3://lc-recordings');

      // Assert
      expect(location).toEqual({ bucket: 'lc-recordings', prefix: '' });
    });
  });

  describe('quoteBundleTimestamps', () => {
    it('should quote the three bundle timestamps and leave other numbers alone', () => {
      // Arrange
      const json =
        '{"createdAt":1795207991.954836130,"updatedAt":1795207991.95,' +
        '"versionCreatedAt":1795207992,"components":{"a":{"configuration":{"createdAt":3}}}}';

      // Act
      const quoted = quoteBundleTimestamps(json);

      // Assert
      expect(JSON.parse(quoted)).toEqual({
        createdAt: '1795207991.954836130',
        updatedAt: '1795207991.95',
        versionCreatedAt: '1795207992',
        components: { a: { configuration: { createdAt: 3 } } },
      });
    });
  });

  describe('quoteBundleTimestampsMiddleware', () => {
    it('should hand the SDK a body with the timestamps quoted', async () => {
      // Arrange
      const response = {
        statusCode: 200,
        body: Readable.from([Buffer.from('{"bundleId":"b1","createdAt":1795207991.954836130}')]),
      };
      const handler = quoteBundleTimestampsMiddleware(async () => ({ response }));

      // Act
      const result = await handler({ request: {} });

      // Assert
      const body = (result.response as { body: unknown }).body;
      expect(await readText(body)).toBe('{"bundleId":"b1","createdAt":"1795207991.954836130"}');
    });
  });
});
