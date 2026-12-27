import {
  MutationCache,
  QueryClient,
  type InvalidateOptions,
  type InvalidateQueryFilters,
  type QueryKey,
} from '@tanstack/react-query';

import { isChangedSinceOpened } from './client';

/**
 * TanStack Query starts a running load again only when the query has data already. A list that is
 * still loading for the first time would then miss what was created in the meantime, and nothing
 * would read it again. This client starts such a load again too.
 */
class ConsoleQueryClient extends QueryClient {
  override invalidateQueries<TaggedKey extends QueryKey = QueryKey>(
    filters?: InvalidateQueryFilters<TaggedKey>,
    options?: InvalidateOptions,
  ): Promise<void> {
    if (filters?.refetchType !== 'none' && options?.cancelRefetch !== false) {
      this.stopFirstLoads(filters);
    }
    return super.invalidateQueries(filters, options);
  }

  /** Only of queries on the page: those are read again right after this. */
  private stopFirstLoads(filters?: InvalidateQueryFilters): void {
    for (const query of this.getQueryCache().findAll({ ...filters, fetchStatus: 'fetching' })) {
      if (query.state.data === undefined && query.isActive() && !query.isDisabled()) {
        void query.cancel({ silent: true });
      }
    }
  }
}

export function createQueryClient(): QueryClient {
  const queryClient: QueryClient = new ConsoleQueryClient({
    mutationCache: new MutationCache({
      // The page shows an older state than the emulator has, so opening the form again would
      // start from the same old state
      onError: (error) => {
        if (isChangedSinceOpened(error)) void queryClient.invalidateQueries();
      },
    }),
    defaultOptions: {
      queries: {
        // Emulator errors (unsupported operation, unreachable) do not heal on an instant
        // retry; the pages offer an explicit Retry action instead.
        retry: false,
        refetchOnWindowFocus: false,
      },
    },
  });
  return queryClient;
}
