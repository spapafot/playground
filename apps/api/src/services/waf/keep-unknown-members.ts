import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import type { WAFV2Client } from '@aws-sdk/client-wafv2';

/** Where the middleware of the response keeps the body for the one that runs after the SDK. */
const RESPONSE_BODY = Symbol('WAF response body');

type JsonObject = Record<string, unknown>;

function isJsonObject(value: unknown): value is JsonObject {
  return (
    typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype
  );
}

/**
 * Adds to `target` every member that `source` has and `target` doesn't, at every depth. Members
 * that both have stay as they are in `target`. Changes `target`.
 */
export function restoreDroppedMembers(target: unknown, source: unknown): void {
  if (Array.isArray(target) && Array.isArray(source)) {
    // Entries can only be paired when none was dropped
    if (target.length !== source.length) return;
    target.forEach((entry, index) => restoreDroppedMembers(entry, source[index]));
    return;
  }
  if (!isJsonObject(target) || !isJsonObject(source)) return;
  for (const [name, value] of Object.entries(source)) {
    if (value === undefined || value === null) continue;
    if (target[name] === undefined) target[name] = value;
    else restoreDroppedMembers(target[name], value);
  }
}

function parseObject(json: string): JsonObject {
  try {
    const value: unknown = JSON.parse(json);
    return isJsonObject(value) ? value : {};
  } catch {
    // The SDK reports a body that is no JSON
    return {};
  }
}

/**
 * The SDK writes a body as bytes or as text, depending on its version. Its bytes pose as a string
 * too and warn when they are used as one, which `Buffer.from(body)` does.
 */
function readRequestBody(body: unknown): string {
  return body instanceof Uint8Array
    ? Buffer.from(body.buffer, body.byteOffset, body.byteLength).toString('utf8')
    : String(body);
}

/**
 * The SDK leaves out each member that its version of the WAF API doesn't know, in answers and in
 * requests. WAF replaces a web ACL as a whole, so a save would then delete a setting of a newer
 * WAF. This hands such members through in both directions.
 */
export function keepUnknownMembers(client: WAFV2Client): WAFV2Client {
  const { middlewareStack } = client;
  middlewareStack.add(
    (next, context) => async (args) => {
      const result = await next(args);
      const response = result.response as { body?: unknown };
      if (response.body instanceof Readable) {
        const body = await text(response.body);
        (context as Record<symbol, unknown>)[RESPONSE_BODY] = body;
        response.body = Readable.from([Buffer.from(body)]);
      }
      return result;
    },
    // Low priority runs before the SDK reads the answer, high priority after it
    { step: 'deserialize', priority: 'low', name: 'readWafResponseMiddleware' },
  );
  middlewareStack.add(
    (next, context) => async (args) => {
      const result = await next(args);
      const body = (context as Record<symbol, unknown>)[RESPONSE_BODY];
      if (typeof body === 'string') restoreDroppedMembers(result.output, parseObject(body));
      return result;
    },
    { step: 'deserialize', priority: 'high', name: 'restoreWafResponseMiddleware' },
  );
  middlewareStack.add(
    (next) => async (args) => {
      const request = args.request as { body?: unknown };
      const body = parseObject(readRequestBody(request.body));
      restoreDroppedMembers(body, args.input);
      request.body = JSON.stringify(body);
      return next(args);
    },
    // After the SDK wrote the body, and before it counts its length and signs it
    { step: 'serialize', priority: 'low', name: 'restoreWafRequestMiddleware' },
  );
  return client;
}
