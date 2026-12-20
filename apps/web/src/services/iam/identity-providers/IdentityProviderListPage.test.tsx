import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { OIDC_ARN, PROVIDERS_URL, providerUrl, SAML_ARN } from './identity-providers-test-data';

const PROVIDERS = [
  { arn: SAML_ARN, name: 'corp-idp', type: 'SAML', createDate: '2026-12-01T10:00:00.000Z' },
  { arn: OIDC_ARN, name: 'token.example.com', type: 'OIDC', createDate: null },
];

describe('IdentityProviderListPage', () => {
  it('should list SAML and OpenID Connect providers with links to their pages', async () => {
    mockApi({ [PROVIDERS_URL]: { body: { identityProviders: PROVIDERS } } });

    renderApp('/iam/identity-providers');

    expect(await screen.findByRole('link', { name: 'corp-idp' })).toHaveAttribute(
      'href',
      `/iam/identity-providers/${encodeURIComponent(SAML_ARN)}`,
    );
    expect(screen.getByText('OpenID Connect')).toBeVisible();
  });

  it('should keep the success message after the deleted provider leaves the list', async () => {
    const user = userEvent.setup();
    let providers = PROVIDERS;
    const fetchMock = mockApi({
      [PROVIDERS_URL]: () => ({ body: { identityProviders: providers } }),
      [`DELETE ${providerUrl(SAML_ARN)}`]: () => {
        providers = PROVIDERS.filter((provider) => provider.arn !== SAML_ARN);
        return { status: 204 };
      },
    });
    renderApp('/iam/identity-providers');

    await user.click(await screen.findByRole('radio', { name: 'Select corp-idp' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete identity provider')).toBeVisible();
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Identity provider corp-idp was deleted.')).toBeVisible();
    await waitFor(() => expect(screen.queryByRole('link', { name: 'corp-idp' })).toBeNull());
    expect(getRequestBodies(fetchMock, 'DELETE', providerUrl(SAML_ARN))).toHaveLength(1);
  });
});
