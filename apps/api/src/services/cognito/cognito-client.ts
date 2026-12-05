import { Readable } from 'node:stream';
import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import type { BaseClientConfig } from '../../emulator/client-factory.js';

const TARGET_HEADER = 'x-amz-target';
/** Only these operations answer with the over-precise timestamps (emulator 1.0.533). */
const AFFECTED_OPERATION = /ManagedLoginBranding/;
/** "CreationDate":1795178101.883623123 -> "CreationDate":1795178101.883 */
const OVER_PRECISE_EPOCH = /("(?:CreationDate|LastModifiedDate)"\s*:\s*-?\d+\.\d{3})\d+/g;

interface RequestWithHeaders {
  headers: Record<string, string | undefined>;
}

interface ResponseWithBody {
  statusCode: number;
  body?: unknown;
}

function hasHeaders(request: unknown): request is RequestWithHeaders {
  return typeof request === 'object' && request !== null && 'headers' in request;
}

function isHttpResponse(response: unknown): response is ResponseWithBody {
  return typeof response === 'object' && response !== null && 'statusCode' in response;
}

/**
 * The emulator writes managed login branding dates as epoch seconds with nine decimals, which
 * the SDK's JSON parser refuses ("Epoch timestamps must be expressed as floating point
 * numbers"). Trimming them to milliseconds keeps the value and makes the response parseable.
 */
export function trimOverPreciseEpochs(json: string): string {
  return json.replace(OVER_PRECISE_EPOCH, '$1');
}

async function readBody(body: unknown): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function createCognitoClient(baseConfig: BaseClientConfig): CognitoIdentityProviderClient {
  const client = new CognitoIdentityProviderClient(baseConfig);
  client.middlewareStack.add(
    (next) => async (args) => {
      const result = await next(args);
      const target = hasHeaders(args.request) ? args.request.headers[TARGET_HEADER] : undefined;
      const response = result.response;
      if (!target || !AFFECTED_OPERATION.test(target) || !isHttpResponse(response)) {
        return result;
      }
      if (response.body) {
        const text = trimOverPreciseEpochs(await readBody(response.body));
        response.body = Readable.from([Buffer.from(text)]);
      }
      return result;
    },
    // Low priority in the deserialize step runs inside the SDK's deserializer, so the body is
    // rewritten before it is parsed
    { step: 'deserialize', priority: 'low', name: 'trimOverPreciseEpochsMiddleware' },
  );
  return client;
}
