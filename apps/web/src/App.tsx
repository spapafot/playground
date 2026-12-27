import { I18nProvider } from '@cloudscape-design/components/i18n';
import englishTexts from '@cloudscape-design/components/i18n/messages/all.en';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

import { createQueryClient } from './api/query-client';
import { AppShell } from './shell/AppShell';
import { NotificationsProvider } from './shell/notifications';

const CLOUDSCAPE_TEXTS = [englishTexts];

/** Expects a react-router Router above it, so tests can supply a memory router. */
export function App() {
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Names the icon buttons of Cloudscape for screen readers, such as remove and close */}
      <I18nProvider locale="en" messages={CLOUDSCAPE_TEXTS}>
        <NotificationsProvider>
          <AppShell />
        </NotificationsProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
