import { Readable } from 'node:stream';

/** The SDK's Date as an ISO string, or null. */
export function toIsoString(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export interface S3LocationParts {
  bucket: string;
  prefix: string;
}

/** "s3://bucket/some/prefix/" as the bucket and the prefix ("" for the bucket root). */
export function parseS3Uri(uri: string): S3LocationParts {
  const path = uri.replace(/^s3:\/\//, '');
  const slash = path.indexOf('/');
  if (slash === -1) return { bucket: path, prefix: '' };
  return { bucket: path.slice(0, slash), prefix: path.slice(slash + 1) };
}

/**
 * The configuration bundle timestamps: epoch seconds by the SDK model, sent by the emulator with
 * nine decimals (1795207991.954836130).
 */
const BUNDLE_TIMESTAMP =
  /("(?:createdAt|updatedAt|versionCreatedAt)"\s*:\s*)(-?\d+(?:\.\d+)?)(?=\s*[,}\]])/g;

/**
 * Quotes the bundle timestamps. When a response holds a document (the components of Get and Get
 * version), the SDK parses its JSON with a reviver that keeps numbers a double cannot hold
 * exactly as NumericValue objects, and its epoch parser then refuses them ("Epoch timestamps
 * must be expressed as floating point numbers or their string representation"). The parser
 * accepts the same number as a string.
 */
export function quoteBundleTimestamps(json: string): string {
  return json.replace(
    BUNDLE_TIMESTAMP,
    (_match, prefix: string, seconds: string) => `${prefix}"${seconds}"`,
  );
}

interface ResponseWithBody {
  statusCode: number;
  body?: unknown;
}

type DeserializeHandler = (args: { request: unknown }) => Promise<{ response: unknown }>;

interface CommandWithMiddleware {
  middlewareStack: {
    add: (
      middleware: (next: DeserializeHandler) => DeserializeHandler,
      options: { step: 'deserialize'; priority: 'low'; name: string },
    ) => void;
  };
}

function isHttpResponse(response: unknown): response is ResponseWithBody {
  return typeof response === 'object' && response !== null && 'statusCode' in response;
}

async function readBody(body: unknown): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** The middleware itself, exported for its unit test. */
export function quoteBundleTimestampsMiddleware(next: DeserializeHandler): DeserializeHandler {
  return async (args) => {
    const result = await next(args);
    const response = result.response;
    if (!isHttpResponse(response) || !response.body) return result;
    const text = quoteBundleTimestamps(await readBody(response.body));
    response.body = Readable.from([Buffer.from(text)]);
    return result;
  };
}

/**
 * Adds the quoting to one command. Only GetConfigurationBundle and GetConfigurationBundleVersion
 * need it; the client is shared by every AgentCore area, so it is added per command.
 */
export function withQuotedBundleTimestamps<Command extends object>(command: Command): Command {
  (command as unknown as CommandWithMiddleware).middlewareStack.add(
    quoteBundleTimestampsMiddleware,
    { step: 'deserialize', priority: 'low', name: 'quoteBundleTimestampsMiddleware' },
  );
  return command;
}

/** The SDK's class for a decimal that a double cannot hold exactly. */
function isExactDecimal(value: unknown): value is { string: string } {
  return typeof value === 'object' && value !== null && 'type' in value && 'string' in value
    ? value.type === 'bigDecimal' && Object.getPrototypeOf(value) !== Object.prototype
    : false;
}

/**
 * A document from the SDK as plain JSON. The SDK reads numbers that a double cannot hold as BigInt
 * or as its own class, and neither can go into an answer. They lose their last digits here.
 */
export function withPlainNumbers(document: unknown): unknown {
  const text = JSON.stringify(document, (_key, value: unknown) => {
    if (typeof value === 'bigint') return Number(value);
    return isExactDecimal(value) ? Number(value.string) : value;
  });
  return JSON.parse(text) as unknown;
}
