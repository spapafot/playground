import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';

import { NotificationsProvider } from '../../../shell/notifications';

/**
 * Renders one Bedrock component with the providers it needs, for tests that do not need the
 * whole app. Pair it with mockApi from src/test/test-utils for the API answers.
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

/** Opens the "3. Inference" select of the Select model modal, so its options can be read. */
export async function openInferenceSelect(user: UserEvent, dialog: HTMLElement): Promise<void> {
  await user.click(within(dialog).getByRole('button', { name: /^3\. Inference/ }));
}

/** Picks an inference option (on-demand or a system profile) in the Select model modal. */
export async function chooseInference(
  user: UserEvent,
  dialog: HTMLElement,
  name: string | RegExp,
): Promise<void> {
  await openInferenceSelect(user, dialog);
  await user.click(await within(dialog).findByRole('option', { name }));
}
