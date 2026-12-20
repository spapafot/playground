import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createKeyDetail, CUSTOMER_KEY_ID, kmsApiUrls, ROOT_ONLY_POLICY } from '../kms-test-data';

const DESCRIPTION_URL = kmsApiUrls.key(CUSTOMER_KEY_ID, '/description');

function keyRoutes() {
  return {
    [kmsApiUrls.key(CUSTOMER_KEY_ID)]: {
      body: { key: createKeyDetail(CUSTOMER_KEY_ID, { description: 'Orders' }) },
    },
    [kmsApiUrls.key(CUSTOMER_KEY_ID, '/policy')]: { body: { policy: ROOT_ONLY_POLICY } },
    [`PUT ${DESCRIPTION_URL}`]: { status: 204 },
  };
}

async function openEditor(user: ReturnType<typeof userEvent.setup>) {
  renderApp(`/kms/keys/${CUSTOMER_KEY_ID}`);
  await screen.findByText('Orders');
  await user.click(screen.getByRole('button', { name: 'Edit description' }));
  return within(await screen.findByRole('dialog', { name: 'Edit description' }));
}

describe('Edit description', () => {
  it('should save the new description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(keyRoutes());
    const dialog = await openEditor(user);
    const description = dialog.getByRole('textbox', { name: /^Description/ });

    // Act
    await user.clear(description);
    await user.type(description, 'Payments');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`Updated the description of ${CUSTOMER_KEY_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', DESCRIPTION_URL)).toEqual([
      { description: 'Payments' },
    ]);
  });

  it('should clear the description when the field is emptied', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(keyRoutes());
    const dialog = await openEditor(user);

    // Act
    await user.clear(dialog.getByRole('textbox', { name: /^Description/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(`Updated the description of ${CUSTOMER_KEY_ID}.`);
    expect(getRequestBodies(fetchMock, 'PUT', DESCRIPTION_URL)).toEqual([{ description: '' }]);
  });
});
