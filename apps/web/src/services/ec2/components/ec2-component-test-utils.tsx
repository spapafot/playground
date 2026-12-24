import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { expect } from 'vitest';

import { NotificationsProvider } from '../../../shell/notifications';

/**
 * Renders one EC2 component with the providers it needs, for tests that do not need the whole
 * app. Pair it with mockApi from src/test/test-utils for the API answers.
 */
export function renderWithProviders(ui: ReactElement): RenderResult & { queryClient: QueryClient } {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const result = render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <NotificationsProvider>{ui}</NotificationsProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return { ...result, queryClient };
}

/** The dialog stays open with the error, and no flash message behind it repeats the text. */
export async function expectErrorInDialog(
  dialogName: string,
  { header, message }: { header: string; message: string },
): Promise<void> {
  const alert = await within(screen.getByRole('dialog', { name: dialogName })).findByRole('alert');
  expect(alert).toHaveTextContent(header);
  expect(alert).toHaveTextContent(message);
  expect(screen.getAllByText(message)).toHaveLength(1);
}
