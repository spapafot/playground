import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { addEpochTimestampFix, epochTimestampsToIso } from './epoch-timestamps.js';

type Middleware = (
  next: () => Promise<{ response: { statusCode: number; body: unknown } }>,
  context: { commandName?: string },
) => (args: { request: unknown }) => Promise<{ response: { statusCode: number; body: unknown } }>;

/** The middleware addEpochTimestampFix installs, taken from a stub client. */
function installedMiddleware(commandNames?: readonly string[]): Middleware {
  let middleware: Middleware | undefined;
  const client = { middlewareStack: { add: (added: Middleware) => (middleware = added) } };
  addEpochTimestampFix(client, commandNames);
  if (!middleware) throw new Error('No middleware was added');
  return middleware;
}

async function bodyAfter(middleware: Middleware, commandName: string, json: string) {
  const next = async () => ({ response: { statusCode: 200, body: Readable.from([json]) } });
  const { response } = await middleware(next, { commandName })({ request: {} });
  const chunks: Buffer[] = [];
  for await (const chunk of response.body as AsyncIterable<Buffer | string>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

describe('epochTimestampsToIso', () => {
  it('should rewrite epoch seconds with nanoseconds as ISO strings', () => {
    // Arrange
    const json = '{"modelSummaries":[{"modelName":"m","creationTime":1795199155.054086792}]}';

    // Act
    const rewritten = epochTimestampsToIso(json);

    // Assert
    expect(JSON.parse(rewritten)).toEqual({
      modelSummaries: [{ modelName: 'm', creationTime: '2026-11-20T18:25:55.054Z' }],
    });
  });

  it('should leave ISO strings, small numbers and other keys alone', () => {
    // Arrange
    const json =
      '{"creationTime":"2026-11-20T18:25:54.554086Z","timeoutDurationInHours":24,"latencyTime":12,"count":1795199155}';

    // Act
    const rewritten = epochTimestampsToIso(json);

    // Assert
    expect(rewritten).toBe(json);
  });

  it('should rewrite every timestamp key of an object', () => {
    // Arrange
    const json =
      '{"lastModifiedTime":1795192857.823330444,"endTime":1795192857,"submitTime":1795192857.5}';

    // Act
    const parsed = JSON.parse(epochTimestampsToIso(json)) as Record<string, string>;

    // Assert
    expect(Object.values(parsed).every((value) => value.endsWith('Z'))).toBe(true);
  });
});

describe('addEpochTimestampFix', () => {
  const json = '{"createdAt":1795199155.5}';

  it('should rewrite the responses of the named commands', async () => {
    // Arrange
    const middleware = installedMiddleware(['ListBrowsersCommand']);

    // Act
    const body = await bodyAfter(middleware, 'ListBrowsersCommand', json);

    // Assert
    expect(JSON.parse(body)).toEqual({ createdAt: '2026-11-20T18:25:55.500Z' });
  });

  it('should leave other commands alone, whose epoch dates are right by model', async () => {
    // Arrange
    const middleware = installedMiddleware(['ListBrowsersCommand']);

    // Act
    const body = await bodyAfter(middleware, 'ListMemoriesCommand', json);

    // Assert
    expect(body).toBe(json);
  });

  it('should rewrite every command when no names are given', async () => {
    // Arrange
    const middleware = installedMiddleware();

    // Act
    const body = await bodyAfter(middleware, 'ListCustomModelsCommand', json);

    // Assert
    expect(body).not.toBe(json);
  });
});
