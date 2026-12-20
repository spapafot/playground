import type { QueryClient, QueryKey } from '@tanstack/react-query';

/**
 * Drops the queries of a deleted resource once no page shows them. Its page stays mounted until
 * the navigation away commits (router updates are transitions), and a query removed while the
 * page still shows it is fetched again on the page's next render, which answers 404.
 */
export function removeQueriesOnceUnused(queryClient: QueryClient, queryKey: QueryKey): void {
  const queryCache = queryClient.getQueryCache();
  const isShown = () => queryCache.findAll({ queryKey, type: 'active' }).length > 0;
  if (!isShown()) {
    queryClient.removeQueries({ queryKey });
    return;
  }
  const unsubscribe = queryCache.subscribe((event) => {
    if (event.type !== 'observerRemoved' || isShown()) return;
    unsubscribe();
    queryClient.removeQueries({ queryKey });
  });
}
