import { MutationCache, QueryClient } from '@tanstack/react-query';

import { isChangedSinceOpened } from './client';

export function createQueryClient(): QueryClient {
  const queryClient: QueryClient = new QueryClient({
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
