import { Readable } from 'node:stream';
import {
  GetWebACLCommand,
  UpdateWebACLCommand,
  type UpdateWebACLCommandInput,
  WAFV2Client,
} from '@aws-sdk/client-wafv2';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepUnknownMembers, restoreDroppedMembers } from './keep-unknown-members.js';

/** A client whose emulator answers with `answer`, and the bodies that it was sent. */
function clientAnswering(answer: unknown) {
  const requests: { body: string; contentLength: string | undefined }[] = [];
  const client = keepUnknownMembers(
    new WAFV2Client({
      region: 'us-east-1',
      endpoint: 'https://127.0.0.1:1',
      credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
      requestHandler: {
        handle: async (request: { body: string | Uint8Array; headers: Record<string, string> }) => {
          requests.push({
            body: Buffer.from(request.body).toString(),
            contentLength: request.headers['content-length'],
          });
          const headers = { 'content-type': 'application/x-amz-json-1.1' };
          const body = Readable.from([Buffer.from(JSON.stringify(answer))]);
          return { response: { statusCode: 200, headers, body } };
        },
      },
    }),
  );
  return { client, requests };
}

const RULE = {
  Name: 'block',
  Priority: 0,
  Statement: {
    NotStatement: { Statement: { FutureStatement: { Words: ['a', 'b'] } } },
  },
  Action: { Block: { FutureOption: true } },
  VisibilityConfig: {
    SampledRequestsEnabled: true,
    CloudWatchMetricsEnabled: true,
    MetricName: 'block',
  },
  FutureRuleSetting: { Level: 3 },
};

describe('keepUnknownMembers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('should not use the bytes of a request as text, which the SDK warns about', async () => {
    // The SDK warns once a minute, so another test may have used up the warning
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 3_600_000 });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { client, requests } = clientAnswering({ WebACLs: [] });

    await client.send(new GetWebACLCommand({ Name: 'shop', Scope: 'REGIONAL', Id: '1' }));

    expect(requests[0]?.body).toBe('{"Name":"shop","Scope":"REGIONAL","Id":"1"}');
    expect(warn).not.toHaveBeenCalled();
  });

  it('should answer with members that the SDK does not know, at every depth', async () => {
    // Arrange
    const { client } = clientAnswering({
      WebACL: { Name: 'shop', Rules: [RULE], FutureSetting: { On: true } },
      LockToken: 'token',
    });

    // Act
    const { WebACL: webAcl, LockToken: lockToken } = await client.send(
      new GetWebACLCommand({ Name: 'shop', Scope: 'REGIONAL', Id: '1' }),
    );

    // Assert
    expect(webAcl).toEqual({ Name: 'shop', Rules: [RULE], FutureSetting: { On: true } });
    expect(lockToken).toBe('token');
  });

  it('should send members that the SDK does not know, with the right length', async () => {
    // Arrange
    const { client, requests } = clientAnswering({ NextLockToken: 'next' });
    const input = {
      Name: 'shop',
      Scope: 'REGIONAL',
      Id: '1',
      LockToken: 'token',
      DefaultAction: { Allow: {} },
      VisibilityConfig: RULE.VisibilityConfig,
      Rules: [RULE],
      FutureSetting: { On: true, Text: 'ü' },
    };

    // Act
    await client.send(new UpdateWebACLCommand(input as unknown as UpdateWebACLCommandInput));

    // Assert
    const [request] = requests;
    expect(JSON.parse(request?.body ?? '')).toEqual(input);
    expect(Number(request?.contentLength)).toBe(Buffer.byteLength(request?.body ?? ''));
  });

  it('should keep the bytes of a search text as the SDK reads and writes them', async () => {
    // Arrange
    const statement = (searchString: unknown) => ({
      ByteMatchStatement: { SearchString: searchString, FutureOption: 1 },
    });
    const { client, requests } = clientAnswering({
      WebACL: { Rules: [{ Statement: statement('YWJj') }] },
    });

    // Act
    const { WebACL: webAcl } = await client.send(
      new GetWebACLCommand({ Name: 'shop', Scope: 'REGIONAL', Id: '1' }),
    );
    await client.send(
      new UpdateWebACLCommand({ Rules: webAcl?.Rules } as unknown as UpdateWebACLCommandInput),
    );

    // Assert
    const bytes = webAcl?.Rules?.[0]?.Statement?.ByteMatchStatement?.SearchString;
    expect(Buffer.from(bytes ?? []).toString()).toBe('abc');
    expect(JSON.parse(requests[1]?.body ?? '')).toEqual({
      Rules: [{ Statement: statement('YWJj') }],
    });
  });
});

describe('restoreDroppedMembers', () => {
  it('should leave a list alone whose entries it cannot pair', () => {
    const target = { list: [{ a: 1 }] };

    restoreDroppedMembers(target, { list: [{ a: 1, b: 2 }, { a: 2 }] });

    expect(target).toEqual({ list: [{ a: 1 }] });
  });
});
