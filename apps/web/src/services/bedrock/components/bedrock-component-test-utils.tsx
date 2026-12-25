import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult, screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import type { Mock } from 'vitest';

import { NotificationsProvider } from '../../../shell/notifications';
import { getRequestBodies } from '../../../test/test-utils';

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

const ROLES_API = '/api/bedrock/service-roles';
const NEW_ROLE_NAME = 'lc-new-role';

export const NEW_ROLE_ARN = `arn:aws:iam::000000000000:role/${NEW_ROLE_NAME}`;

/** What a form is told about a save that failed after Bedrock may have stored the new role. */
export const NEW_ROLE_KEPT_TEXT = `The new service role ${NEW_ROLE_NAME} was kept, because the save may have gone through. If nothing uses the role, delete it in IAM.`;

/** Lets a form make the role that nameNewRole named, and delete it again. */
export const NEW_ROLE_ROUTES = {
  [`POST ${ROLES_API}`]: {
    status: 201,
    body: {
      role: {
        name: NEW_ROLE_NAME,
        arn: NEW_ROLE_ARN,
        servicePrincipals: ['bedrock.amazonaws.com'],
        createdAt: null,
      },
    },
  },
  [`DELETE ${ROLES_API}/${NEW_ROLE_NAME}`]: { status: 204 },
};

/** Replaces the random name of the new service role, so that a test knows which one is deleted. */
export async function nameNewRole(user: UserEvent): Promise<void> {
  const roleName = screen.getByRole('textbox', { name: /Service role name/ });
  await user.clear(roleName);
  await user.type(roleName, NEW_ROLE_NAME);
}

/** How often the role that nameNewRole named was made and deleted again. */
export function countNewRoles(fetchMock: Mock): { made: number; deleted: number } {
  return {
    made: getRequestBodies(fetchMock, 'POST', ROLES_API).length,
    deleted: getRequestBodies(fetchMock, 'DELETE', `${ROLES_API}/${NEW_ROLE_NAME}`).length,
  };
}
