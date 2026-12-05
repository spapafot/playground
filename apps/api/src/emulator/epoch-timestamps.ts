import { Readable } from 'node:stream';

/**
 * A timestamp member written as epoch seconds: a key ending in "Time" or "At" ("creationTime",
 * "lastModifiedTime", "submitTime", "updatedAt") whose value is a JSON number.
 */
const EPOCH_TIMESTAMP = /("[A-Za-z]*(?:Time|At)"\s*:\s*)(-?\d+(?:\.\d+)?)(?=\s*[,}\]])/g;
/** Anything below this is a count or a duration, not a date (1e9 s is 2001-09-09). */
const MIN_EPOCH_SECONDS = 1e9;
const MS_PER_SECOND = 1000;

interface ResponseWithBody {
  statusCode: number;
  body?: unknown;
}

interface ClientWithMiddleware {
  middlewareStack: {
    add: (
      middleware: (
        next: (args: { request: unknown }) => Promise<{ response: unknown }>,
        context: { commandName?: string },
      ) => (args: { request: unknown }) => Promise<{ response: unknown }>,
      options: { step: 'deserialize'; priority: 'low'; name: string },
    ) => void;
  };
}

function isHttpResponse(response: unknown): response is ResponseWithBody {
  return typeof response === 'object' && response !== null && 'statusCode' in response;
}

/**
 * Some emulator services answer dates as epoch seconds with nine decimals where the SDK expects
 * RFC 3339 strings, and the SDK then throws "RFC-3339 date-times must be expressed as strings"
 * (release 1.0.533: Bedrock ListCustomModels, GetCustomModel, ListModelCustomizationJobs and
 * ListEvaluationJobs; AgentCore ListBrowsers). Rewriting them as ISO strings keeps the value.
 */
export function epochTimestampsToIso(json: string): string {
  return json.replace(EPOCH_TIMESTAMP, (match, prefix: string, seconds: string) => {
    const value = Number(seconds);
    if (!Number.isFinite(value) || value < MIN_EPOCH_SECONDS) return match;
    return `${prefix}"${new Date(Math.round(value * MS_PER_SECOND)).toISOString()}"`;
  });
}

async function readBody(body: unknown): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Rewrites the JSON responses of a rest-json SDK client before the SDK parses it. Without
 * `commandNames` it rewrites every response, which suits a service whose date members are all
 * RFC 3339 strings (Bedrock's control plane). A service that mixes formats (AgentCore: memories
 * and OAuth2 providers are epoch numbers by model) names the commands to rewrite, for example
 * ['ListBrowsersCommand'], because rewriting an epoch member breaks its parsing.
 */
export function addEpochTimestampFix<Client extends object>(
  client: Client,
  commandNames?: readonly string[],
): Client {
  (client as unknown as ClientWithMiddleware).middlewareStack.add(
    (next, context) => async (args) => {
      const result = await next(args);
      if (commandNames && !commandNames.includes(context.commandName ?? '')) return result;
      const response = result.response;
      if (!isHttpResponse(response) || !response.body) return result;
      const text = epochTimestampsToIso(await readBody(response.body));
      response.body = Readable.from([Buffer.from(text)]);
      return result;
    },
    // Low priority in the deserialize step runs inside the SDK's deserializer, so the body is
    // rewritten before it is parsed
    { step: 'deserialize', priority: 'low', name: 'epochTimestampsToIsoMiddleware' },
  );
  return client;
}
