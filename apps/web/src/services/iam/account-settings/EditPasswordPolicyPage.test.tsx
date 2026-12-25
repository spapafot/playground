import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';

const POLICY_URL = '/api/iam/password-policy';

function mockPolicy(passwordPolicy: unknown) {
  return mockApi({
    [`GET ${POLICY_URL}`]: { body: { passwordPolicy } },
    [`PUT ${POLICY_URL}`]: { status: 204 },
    [`DELETE ${POLICY_URL}`]: { status: 204 },
    '/api/iam/sts-settings': { body: { stsSettings: { globalEndpointTokenVersion: 'v1Token' } } },
  });
}

describe('EditPasswordPolicyPage', () => {
  it('should save a custom policy with the chosen requirements', async () => {
    const user = userEvent.setup();
    const fetchMock = mockPolicy(null);
    renderApp('/iam/account-settings/password-policy');

    await user.click(await screen.findByRole('radio', { name: /Custom/ }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Password minimum length/ }), {
      target: { value: '14' },
    });
    await user.click(screen.getByRole('checkbox', { name: /Require at least one number/ }));
    await user.click(screen.getByRole('checkbox', { name: /Prevent password reuse/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([
        {
          minimumPasswordLength: 14,
          requireUppercaseCharacters: false,
          requireLowercaseCharacters: false,
          requireNumbers: true,
          requireSymbols: false,
          maxPasswordAge: null,
          hardExpiry: false,
          allowUsersToChangePassword: false,
          passwordReusePrevention: 5,
          loaded: null,
        },
      ]),
    );
    expect(await screen.findByText('Password policy updated.')).toBeVisible();
  });

  it('should show a plain message and send nothing for a length out of range', async () => {
    const user = userEvent.setup();
    const fetchMock = mockPolicy(null);
    renderApp('/iam/account-settings/password-policy');

    await user.click(await screen.findByRole('radio', { name: /Custom/ }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Password minimum length/ }), {
      target: { value: '200' },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Enter a whole number from 6 to 128.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([]);
  });

  it('should delete the custom policy when IAM default is chosen', async () => {
    const user = userEvent.setup();
    const fetchMock = mockPolicy({
      minimumPasswordLength: 10,
      requireUppercaseCharacters: false,
      requireLowercaseCharacters: false,
      requireNumbers: false,
      requireSymbols: false,
      maxPasswordAge: null,
      hardExpiry: false,
      allowUsersToChangePassword: false,
      passwordReusePrevention: null,
    });
    renderApp('/iam/account-settings/password-policy');

    await user.click(await screen.findByRole('radio', { name: /IAM default/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'DELETE', POLICY_URL)).toHaveLength(1));
  });
});
