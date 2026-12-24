import type { UseQueryResult } from '@tanstack/react-query';

type FreshnessOf<Data> = Pick<UseQueryResult<Data, unknown>, 'data' | 'isFetchedAfterMount'>;

/**
 * The data of a query, but only once it was read again after this component appeared. A page that
 * fills a form waits for it: the cache can hold a state from minutes ago, and a save built from
 * that is refused, or undoes a change made elsewhere. The query must be read in the component that
 * opens with the form, not in a page that was open before.
 */
export function freshData<Data>({
  data,
  isFetchedAfterMount,
}: FreshnessOf<Data>): Data | undefined {
  return isFetchedAfterMount ? data : undefined;
}
