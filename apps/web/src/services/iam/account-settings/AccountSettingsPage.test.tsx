import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';

const POLICY_URL = '/api/iam/password-policy';
const STS_URL = '/api/iam/sts-settings';
const CUSTOM_POLICY = {
  minimumPasswordLength: 10,
  requireUppercaseCharacters: false,
  requireLowercaseCharacters: false,
  requireNumbers: false,
  requireSymbols: true,
  maxPasswordAge: null,
  hardExpiry: false,
  allowUsersToChangePassword: false,
  passwordReusePrevention: null,
};

function mockSettings(passwordPolicy: unknown) {
  return mockApi({
    [POLICY_URL]: { body: { passwordPolicy } },
    [`GET ${STS_URL}`]: { body: { stsSettings: { globalEndpointTokenVersion: 'v1Token' } } },
    [`PUT ${STS_URL}`]: { status: 204 },
  });
}

describe('AccountSettingsPage', () => {
  it('should list the IAM default rules when the account has no password policy', async () => {
    mockSettings(null);

    renderApp('/iam/account-settings');

    expect(
      await screen.findByText('This AWS account uses the following default password policy:'),
    ).toBeVisible();
    expect(screen.getByText('Minimum password length is 8 characters')).toBeVisible();
  });

  it('should list the rules of a custom password policy', async () => {
    mockSettings(CUSTOM_POLICY);

    renderApp('/iam/account-settings');

    expect(
      await screen.findByText('This AWS account uses the following custom password policy:'),
    ).toBeVisible();
    expect(screen.getByText('Minimum password length is 10 characters')).toBeVisible();
    expect(screen.getByText(/Require at least one non-alphanumeric character/)).toBeVisible();
    expect(screen.getByText('Never expire password')).toBeVisible();
  });

  it('should save the global endpoint token version from the Edit dialog', async () => {
    const user = userEvent.setup();
    const fetchMock = mockSettings(null);
    renderApp('/iam/account-settings');
    expect(await screen.findByText('Valid only in AWS Regions enabled by default')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Edit global endpoint' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: /Valid in all AWS Regions/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', STS_URL)).toEqual([
        { globalEndpointTokenVersion: 'v2Token' },
      ]),
    );
    expect(await screen.findByText('Global endpoint session tokens updated.')).toBeVisible();
  });
});
