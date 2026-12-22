import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

import { refreshAfterDelete, removeQueriesOnceUnused } from './remove-queries-once-unused';

const DETAIL_KEY = ['apigateway', 'api-keys', 'k1'] as const;
const SUB_KEY = ['apigateway', 'api-keys', 'k1', 'usage-plans'] as const;

function createClientWithData(): QueryClient {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(DETAIL_KEY, { id: 'k1' });
  queryClient.setQueryData(SUB_KEY, []);
  return queryClient;
}

function observe(queryClient: QueryClient, queryKey: readonly string[]): () => void {
  const observer = new QueryObserver(queryClient, {
    queryKey,
    queryFn: () => new Promise<never>(() => undefined),
    staleTime: Infinity,
  });
  return observer.subscribe(() => undefined);
}

describe('removeQueriesOnceUnused', () => {
  it('should remove the queries at once when no page shows them', () => {
    // Arrange
    const queryClient = createClientWithData();

    // Act
    removeQueriesOnceUnused(queryClient, DETAIL_KEY);

    // Assert
    expect(queryClient.getQueryCache().findAll({ queryKey: DETAIL_KEY })).toEqual([]);
  });

  it('should keep the queries while a page shows them and remove them after the last one goes', () => {
    // Arrange
    const queryClient = createClientWithData();
    const stopDetail = observe(queryClient, [...DETAIL_KEY]);
    const stopSub = observe(queryClient, [...SUB_KEY]);

    // Act
    removeQueriesOnceUnused(queryClient, DETAIL_KEY);
    stopDetail();
    const keptWhileShown = queryClient.getQueryData(SUB_KEY);
    stopSub();

    // Assert
    expect(keptWhileShown).toEqual([]);
    expect(queryClient.getQueryCache().findAll({ queryKey: DETAIL_KEY })).toEqual([]);
  });
});

describe('refreshAfterDelete', () => {
  it('should refresh the list but not the queries of the deleted resource', async () => {
    // Arrange
    const listKey = ['apigateway', 'api-keys'] as const;
    const otherKey = [...listKey, 'k2'] as const;
    const queryClient = createClientWithData();
    queryClient.setQueryData(listKey, []);
    queryClient.setQueryData(otherKey, { id: 'k2' });
    const stopDetail = observe(queryClient, [...DETAIL_KEY]);

    // Act
    await refreshAfterDelete(queryClient, DETAIL_KEY, [listKey]);

    // Assert
    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(otherKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(DETAIL_KEY)?.isInvalidated).toBe(false);
    stopDetail();
    expect(queryClient.getQueryState(DETAIL_KEY)).toBeUndefined();
  });
});
