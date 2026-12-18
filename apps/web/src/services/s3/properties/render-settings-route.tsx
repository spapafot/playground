import Flashbar from '@cloudscape-design/components/flashbar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, type MemoryRouterProps, Route, Routes, useLocation } from 'react-router-dom';

import { NotificationsProvider, useNotificationItems } from '../../../shell/notifications';

/** A path, or a location with the router state of the page before it. */
type InitialEntry = NonNullable<MemoryRouterProps['initialEntries']>[number];

export interface TestRoute {
  path: string;
  element: ReactElement;
}

function Notifications() {
  return <Flashbar items={useNotificationItems()} />;
}

/** Prints the current URL, so a test can assert where a page navigated to. */
export function LocationProbe() {
  const { pathname, search } = useLocation();
  return <div data-testid="location">{`${pathname}${search}`}</div>;
}

/**
 * Renders bucket settings screens with the providers they need but without the app shell, so
 * these tests do not depend on the other S3 pages that share the bucket route.
 */
export function renderSettingsRoute(initialEntry: InitialEntry, routes: TestRoute[]): RenderResult {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={queryClient}>
        <NotificationsProvider>
          <Notifications />
          <Routes>
            {routes.map((route) => (
              <Route key={route.path} path={route.path} element={route.element} />
            ))}
          </Routes>
        </NotificationsProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
