import { ApiError } from '../../../api/client';

export interface BatchResult<Item> {
  succeeded: Item[];
  failures: { item: Item; error: ApiError }[];
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(0, 'UNKNOWN_ERROR', error instanceof Error ? error.message : String(error));
}

/**
 * Runs the action for each item in turn and reports which ones failed instead of stopping, for
 * the Network & Security lists' multi-row deletes.
 */
export async function runEach<Item>(
  items: readonly Item[],
  action: (item: Item) => Promise<void>,
): Promise<BatchResult<Item>> {
  const result: BatchResult<Item> = { succeeded: [], failures: [] };
  for (const item of items) {
    try {
      await action(item);
      result.succeeded.push(item);
    } catch (error) {
      result.failures.push({ item, error: toApiError(error) });
    }
  }
  return result;
}
