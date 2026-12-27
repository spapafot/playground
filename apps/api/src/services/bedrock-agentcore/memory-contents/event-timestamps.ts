import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import type { BedrockAgentCoreClient } from '@aws-sdk/client-bedrock-agentcore';

const EVENT_COMMANDS = ['CreateEventCommand', 'ListEventsCommand', 'GetEventCommand'];
/** The decimals of an event's time after the milliseconds. */
const NANOSECONDS = /("eventTimestamp"\s*:\s*\d+\.\d{3})\d+/g;

export function withoutNanoseconds(json: string): string {
  return json.replace(NANOSECONDS, '$1');
}

/**
 * The emulator writes the time of a memory event as epoch seconds with nine decimals, and the SDK
 * refuses more than three. Without this no event can be created or listed.
 */
export function addEventTimestampFix(client: BedrockAgentCoreClient): BedrockAgentCoreClient {
  client.middlewareStack.add(
    (next, { commandName }) =>
      async (args) => {
        const result = await next(args);
        const response = result.response as { body?: unknown };
        if (EVENT_COMMANDS.includes(commandName ?? '') && response.body instanceof Readable) {
          response.body = Readable.from([
            Buffer.from(withoutNanoseconds(await text(response.body))),
          ]);
        }
        return result;
      },
    // Low priority in the deserialize step runs before the SDK parses the body
    { step: 'deserialize', priority: 'low', name: 'eventTimestampMiddleware' },
  );
  return client;
}
