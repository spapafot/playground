import type { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import type { ApiGatewayV2Client } from '@aws-sdk/client-apigatewayv2';

const NOT_FOUND_ERROR = 'NotFoundException';
/** Such as "Invalid Method identifier specified" or "Invalid model name specified: Pet". */
const MISSING_RESOURCE_PATTERN = /^Invalid (.+?) (?:identifier|id|name|status code) specified/i;
const MISSING_MAPPING_PATTERN = /^Unable to find ApiMapping /;
const ACRONYM_PATTERN = /\b(?:api|vpc)\b/g;

/**
 * API Gateway calls the identifier of a deleted resource invalid, which reads as if the user had
 * typed it. Answers the same in plain words, or the text itself when it says something else.
 */
export function describeMissingResource(message: string): string {
  const resource = MISSING_MAPPING_PATTERN.test(message)
    ? 'API mapping'
    : MISSING_RESOURCE_PATTERN.exec(message)?.[1]
        ?.toLowerCase()
        .replace(ACRONYM_PATTERN, (acronym) => acronym.toUpperCase());
  return resource
    ? `The ${resource} does not exist any more. Open the page again to see the current state.`
    : message;
}

/** Every call of the client then names a missing resource in plain words. */
export function withMissingResourceTexts<Client extends APIGatewayClient | ApiGatewayV2Client>(
  client: Client,
): Client {
  const { middlewareStack } = client as APIGatewayClient;
  middlewareStack.add(
    (next) => async (args) => {
      try {
        return await next(args);
      } catch (error) {
        if (error instanceof Error && error.name === NOT_FOUND_ERROR) {
          error.message = describeMissingResource(error.message);
        }
        throw error;
      }
    },
    { step: 'initialize', name: 'missingResourceTexts' },
  );
  return client;
}
