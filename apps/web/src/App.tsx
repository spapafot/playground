import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

import { AppShell } from './shell/AppShell';
import { NotificationsProvider } from './shell/notifications';

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Emulator errors (unsupported operation, unreachable) do not heal on an instant
        // retry; the pages offer an explicit Retry action instead.
        retry: false,
        refetchOnWindowFocus: false,
      },
    },
  });
}

/** Expects a react-router Router above it, so tests can supply a memory router. */
export function App() {
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <NotificationsProvider>
        <AppShell />
      </NotificationsProvider>
    </QueryClientProvider>
  );
}
