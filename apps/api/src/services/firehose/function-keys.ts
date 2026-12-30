import type { DestinationSettings } from './destination.js';
import { badRequest } from './firehose-common.js';

const FUNCTION_KEY_PATTERN = /!\{partitionKeyFromLambda:([^}]+)\}/;

type KeySettings = Pick<DestinationSettings, 'destination' | 'transformation'>;

/** A key that the prefix takes from a Lambda function while the stream has none. */
function findKeyWithoutFunction({ destination, transformation }: KeySettings): string | undefined {
  if (destination.type !== 'S3' || !destination.isPartitioned || transformation.lambda) {
    return undefined;
  }
  return FUNCTION_KEY_PATTERN.exec(destination.prefix)?.[1];
}

/**
 * Firehose takes such a prefix, but then every record fails. The prefix and the function are on
 * two pages, and each page knows the other setting only as it was when the page was opened. A
 * stream that is stored that way already can still change in other settings.
 */
export function assertFunctionForKeys(next: KeySettings, current?: KeySettings): void {
  const key = findKeyWithoutFunction(next);
  if (key === undefined || (current && findKeyWithoutFunction(current) === key)) return;
  throw badRequest(
    `The S3 bucket prefix takes the key "${key}" from a Lambda function, but the stream would have no function. Nothing was saved.`,
  );
}
