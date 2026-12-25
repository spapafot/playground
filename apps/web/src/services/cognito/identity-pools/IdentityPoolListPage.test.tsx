import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import {
  IDENTITY_POOL_PATH,
  IDENTITY_POOL_URL,
  IDENTITY_POOLS_URL,
  TEST_IDENTITY_POOL_ID,
} from './identity-pools-test-data';

const LIST_PATH = '/cognito/identity-pools';
const POOL = { id: TEST_IDENTITY_POOL_ID, name: 'lc-cog-identities' };
const OTHER_POOL = { id: 'us-east-1:99999999-2222-4333-8444-555555555555', name: 'other' };

describe('IdentityPoolListPage', () => {
  it('should list the pools and find one by its ID', async () => {
    const user = userEvent.setup();
    mockApi({ [IDENTITY_POOLS_URL]: { body: { identityPools: [POOL, OTHER_POOL] } } });

    renderApp(LIST_PATH);

    expect(await screen.findByRole('link', { name: POOL.name })).toHaveAttribute(
      'href',
      IDENTITY_POOL_PATH,
    );
    await user.type(
      screen.getByPlaceholderText('Search identity pools by name or ID'),
      OTHER_POOL.id,
    );
    expect(screen.queryByRole('link', { name: POOL.name })).not.toBeInTheDocument();
    expect(screen.getAllByText('1 match')).not.toHaveLength(0);
  });

  it('should delete a pool after its name is typed', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [IDENTITY_POOLS_URL]: () => ({ body: { identityPools: isDeleted ? [] : [POOL] } }),
      [`DELETE ${IDENTITY_POOL_URL}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);

    await user.click(await screen.findByRole('radio', { name: `Select ${POOL.name}` }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();
    await user.type(dialog.getByRole('textbox'), POOL.name);
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText(`Identity pool ${POOL.name} deleted.`)).toBeInTheDocument();
    expect(await screen.findByText('No identity pools')).toBeInTheDocument();
  });

  it('should keep the dialog open with the reason when a delete fails', async () => {
    const user = userEvent.setup();
    mockApi({
      [IDENTITY_POOLS_URL]: { body: { identityPools: [POOL] } },
      [`DELETE ${IDENTITY_POOL_URL}`]: { status: 400, body: errorBody('Refused', 'Not now.') },
    });
    renderApp(LIST_PATH);

    await user.click(await screen.findByRole('radio', { name: `Select ${POOL.name}` }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.type(dialog.getByRole('textbox'), POOL.name);
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    expect(await dialog.findByText('Not now.')).toBeInTheDocument();
  });
});
