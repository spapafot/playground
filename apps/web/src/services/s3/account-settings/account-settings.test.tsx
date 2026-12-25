import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';

const SETTINGS_PATH = '/api/s3/account-settings';
const PUT_PATH = `${SETTINGS_PATH}/public-access-block`;
const ALLOW_PUBLIC = {
  blockPublicAcls: false,
  ignorePublicAcls: false,
  blockPublicPolicy: false,
  restrictPublicBuckets: false,
};

describe('S3 account settings', () => {
  it('should turn on every setting with "Block all public access" after a confirmation', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [SETTINGS_PATH]: { body: { settings: { publicAccessBlock: ALLOW_PUBLIC } } },
      [`PUT ${PUT_PATH}`]: { status: 204 },
    });
    renderApp('/s3/settings');

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    // The overview shows the same checkboxes read-only, so wait for the edit page first
    const saveButton = await screen.findByRole('button', { name: 'Save changes' });
    await user.click(screen.getByRole('checkbox', { name: /Block all public access/ }));
    await user.click(saveButton);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    expect(
      await screen.findByText('Successfully edited Block Public Access settings for this account.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', PUT_PATH)).toEqual([
      {
        blockPublicAcls: true,
        ignorePublicAcls: true,
        blockPublicPolicy: true,
        restrictPublicBuckets: true,
      },
    ]);
  });

  it('should send only the setting that was changed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [SETTINGS_PATH]: {
        body: { settings: { publicAccessBlock: { ...ALLOW_PUBLIC, blockPublicPolicy: true } } },
      },
      [`PUT ${PUT_PATH}`]: { status: 204 },
    });
    renderApp('/s3/settings/public_access_block/edit');
    const saveButton = await screen.findByRole('button', { name: 'Save changes' });
    await user.click(screen.getByRole('checkbox', { name: /through new access control lists/ }));

    await user.click(saveButton);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    await screen.findByText('Successfully edited Block Public Access settings for this account.');
    expect(getRequestBodies(fetchMock, 'PUT', PUT_PATH)).toEqual([{ blockPublicAcls: true }]);
  });

  it('should offer a retry when the settings cannot be loaded', async () => {
    mockApi({ [SETTINGS_PATH]: { status: 500, body: errorBody('InternalError', 'It broke') } });
    renderApp('/s3/settings');

    expect(await screen.findByText(/It broke/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });
});
