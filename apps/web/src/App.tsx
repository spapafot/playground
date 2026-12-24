import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

import { createQueryClient } from './api/query-client';
import { AppShell } from './shell/AppShell';
import { NotificationsProvider } from './shell/notifications';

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
