import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail, createUserPoolSummary } from '../cognito-test-data';
import type { UserPoolDetail } from '../cognito-types';

const POOL_NAME = 'orders-pool';
const PREFIX = 'orders-login';
const CUSTOM_DOMAIN = 'auth.example.com';
const CONFIRMED_BOTH = `${cognitoApiUrls.userPool()}?domain=${PREFIX}&domain=${CUSTOM_DOMAIN}`;
const CONFIRMED_PREFIX = `${cognitoApiUrls.userPool()}?domain=${PREFIX}`;

function poolRoute(overrides: Partial<UserPoolDetail>) {
  return { body: { userPool: createUserPoolDetail({ name: POOL_NAME, ...overrides }) } };
}

async function openDialog(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  renderApp('/cognito/user-pools');
  await user.click(await screen.findByRole('radio', { name: `Select ${POOL_NAME}` }));
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  const dialog = await screen.findByRole('dialog', { name: `Delete user pool ${POOL_NAME}?` });
  await user.type(within(dialog).getByPlaceholderText(POOL_NAME), POOL_NAME);
  return dialog;
}

const listRoute = {
  [cognitoApiUrls.userPools]: {
    body: { userPools: [createUserPoolSummary({ name: POOL_NAME })] },
  },
};

describe('DeleteUserPoolModal', () => {
  it('should delete the pool only after the user permits to delete each domain', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...listRoute,
      [cognitoApiUrls.userPool()]: poolRoute({ domain: PREFIX, customDomain: CUSTOM_DOMAIN }),
      [`DELETE ${CONFIRMED_BOTH}`]: { status: 204 },
    });
    const dialog = within(await openDialog(user));
    const deleteButton = dialog.getByRole('button', { name: 'Delete' });

    // Act
    await user.click(
      await dialog.findByRole('checkbox', { name: `Delete Cognito domain ${PREFIX}` }),
    );
    expect(deleteButton).toBeDisabled();
    await user.click(
      dialog.getByRole('checkbox', { name: `Delete custom domain ${CUSTOM_DOMAIN}` }),
    );
    await user.click(deleteButton);

    // Assert
    expect(await screen.findByText(`User pool ${POOL_NAME} deleted.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', CONFIRMED_BOTH)).toHaveLength(1);
  });

  it('should ask for nothing else when the pool has no domain', async () => {
    const user = userEvent.setup();
    mockApi({ ...listRoute, [cognitoApiUrls.userPool()]: poolRoute({}) });

    const dialog = within(await openDialog(user));

    await waitFor(() => expect(dialog.getByRole('button', { name: 'Delete' })).toBeEnabled());
    expect(dialog.queryByRole('checkbox')).toBeNull();
    expect(dialog.queryByText(/prerequisite actions/)).toBeNull();
  });

  it('should ask for the domain that was added while the dialog was open', async () => {
    // Arrange
    const user = userEvent.setup();
    let isRefused = false;
    mockApi({
      ...listRoute,
      [cognitoApiUrls.userPool()]: () => ({
        body: {
          userPool: createUserPoolDetail({
            name: POOL_NAME,
            domain: PREFIX,
            customDomain: isRefused ? CUSTOM_DOMAIN : null,
          }),
        },
      }),
      [`DELETE ${CONFIRMED_PREFIX}`]: () => {
        isRefused = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'The domain changed') };
      },
    });
    const dialog = within(await openDialog(user));
    await user.click(
      await dialog.findByRole('checkbox', { name: `Delete Cognito domain ${PREFIX}` }),
    );

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await dialog.findByText(/The user pool has another domain now/)).toBeVisible();
    expect(
      await dialog.findByRole('checkbox', { name: `Delete custom domain ${CUSTOM_DOMAIN}` }),
    ).not.toBeChecked();
    expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  it('should not delete a pool whose domains cannot be read', async () => {
    const user = userEvent.setup();
    mockApi({
      ...listRoute,
      [cognitoApiUrls.userPool()]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'down') },
    });

    const dialog = within(await openDialog(user));

    expect(await dialog.findByText('Failed to load user pool')).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });
});
