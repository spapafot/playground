import type { LambdaClient } from '@aws-sdk/client-lambda';

const NOT_FOUND_ERROR = 'ResourceNotFoundException';
const LATEST_QUALIFIER = '$LATEST';
const REOPEN_HINT = 'Open the page again to see the current state.';
/** Such as "Function not found: arn:aws:lambda:<region>:<account id>:function:orders:live". */
const MISSING_FUNCTION_PATTERN =
  /^(?:Function not found|Alias not found|Cannot find alias arn): arn:[^:]+:lambda:[^:]*:[^:]*:function:([^:]+)(?::(.+))?$/;
const MISSING_RESOURCE_TEXT = 'The resource you requested does not exist.';

/** Lambda's answer for a deleted resource in plain words, or the text itself when it is another. */
export function describeMissingResource(message: string): string {
  if (message === MISSING_RESOURCE_TEXT) {
    return `The resource does not exist any more. ${REOPEN_HINT}`;
  }
  const [, functionName, qualifier] = MISSING_FUNCTION_PATTERN.exec(message) ?? [];
  if (!functionName) return message;
  if (!qualifier || qualifier === LATEST_QUALIFIER) {
    return `The function ${functionName} does not exist any more. ${REOPEN_HINT}`;
  }
  const kind = /^\d+$/.test(qualifier) ? 'version' : 'alias';
  return `The ${kind} ${qualifier} of the function ${functionName} does not exist any more. ${REOPEN_HINT}`;
}

/** Every call of the client then names a missing function in plain words. */
export function withMissingResourceTexts(client: LambdaClient): LambdaClient {
  client.middlewareStack.add(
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
