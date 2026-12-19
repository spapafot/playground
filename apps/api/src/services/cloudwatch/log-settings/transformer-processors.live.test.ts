import { expect, it } from 'vitest';
import { describeLive, liveApp } from '../../../test/live-emulator.js';

const HTTP_OK = 200;
const app = liveApp();
const EVENT = JSON.stringify({
  user: 'Ana',
  level: ' Warn ',
  path: 'a/b',
  when: '2026-12-19T08:00:00Z',
  msg: 'hello world',
  secret: 'x',
  meta: {},
});

async function transform(processors: unknown[], message = EVENT) {
  const response = await app.request('/api/cloudwatch/transformers/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ processors, logEventMessages: [message] }),
  });
  const body = (await response.json()) as {
    transformedLogs: Array<{ transformedMessage: string }>;
  };
  return {
    status: response.status,
    result: JSON.parse(body.transformedLogs[0]?.transformedMessage ?? '{}') as Record<
      string,
      unknown
    >,
  };
}

describeLive('Transformer processors of the form against the emulator', () => {
  it('should run the key and string processors after a JSON parser', async () => {
    // Act
    const { status, result } = await transform([
      { parseJSON: {} },
      { addKeys: { entries: [{ key: 'env', value: 'PROD' }] } },
      { deleteKeys: { withKeys: ['secret'] } },
      { renameKeys: { entries: [{ key: 'msg', renameTo: 'message' }] } },
      { copyValue: { entries: [{ source: 'user', target: 'owner' }] } },
      // The emulator moves the source under a target key that must exist
      { moveKeys: { entries: [{ source: 'owner', target: 'meta' }] } },
      { upperCaseString: { withKeys: ['user'] } },
      { lowerCaseString: { withKeys: ['env'] } },
      { trimString: { withKeys: ['level'] } },
      { splitString: { entries: [{ source: 'path', delimiter: '/' }] } },
      { substituteString: { entries: [{ source: 'message', from: 'w.rld', to: 'there' }] } },
      {
        dateTimeConverter: {
          source: 'when',
          target: 'day',
          matchPatterns: ["yyyy-MM-dd'T'HH:mm:ss'Z'"],
          targetFormat: 'yyyy-MM-dd',
        },
      },
    ]);

    // Assert
    expect(status).toBe(HTTP_OK);
    expect(result).toMatchObject({
      user: 'ANA',
      meta: { owner: 'Ana' },
      level: 'Warn',
      path: ['a', 'b'],
      message: 'hello there',
      env: 'prod',
      day: '2026-12-19',
    });
    expect(result).not.toHaveProperty('secret');
    expect(result).not.toHaveProperty('owner');
  });

  it('should parse with grok and key-value parsers', async () => {
    // Act
    const grok = await transform([{ grok: { match: '%{WORD:verb} %{NUMBER:code}' } }], 'GET 200');
    const keyValue = await transform(
      [{ parseKeyValue: { fieldDelimiter: ' ', keyValueDelimiter: ':', keyPrefix: 'p_' } }],
      'a:1 b:2',
    );

    // Assert
    expect(grok.result).toEqual({ verb: 'GET', code: '200' });
    expect(keyValue.result).toEqual({ p_a: '1', p_b: '2' });
  });
});
