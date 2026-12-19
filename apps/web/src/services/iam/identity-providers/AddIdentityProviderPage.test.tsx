import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createOidcDetail,
  createSamlDetail,
  METADATA,
  OIDC_ARN,
  PROVIDERS_URL,
  providerUrl,
  SAML_ARN,
} from './identity-providers-test-data';

const SAML_URL = `${PROVIDERS_URL}/saml`;
const OIDC_URL = `${PROVIDERS_URL}/oidc`;

function metadataInput(): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('No file input');
  return input;
}

describe('AddIdentityProviderPage', () => {
  it('should add a SAML provider from its metadata file and open its page', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${SAML_URL}`]: { status: 201, body: { arn: SAML_ARN } },
      [providerUrl(SAML_ARN)]: { body: { identityProvider: createSamlDetail() } },
    });
    renderApp('/iam/identity-providers/create');

    await user.type(await screen.findByRole('textbox', { name: /Provider name/ }), 'corp-idp');
    await user.upload(metadataInput(), new File([METADATA], 'metadata.xml', { type: 'text/xml' }));
    await user.click(screen.getByRole('button', { name: 'Add provider' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', SAML_URL)).toEqual([
        { name: 'corp-idp', metadataDocument: METADATA },
      ]),
    );
    expect(await screen.findByText('Identity provider corp-idp added.')).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: 'corp-idp' })).toBeVisible();
  });

  it('should explain a missing metadata document and a bad name before sending', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp('/iam/identity-providers/create');

    await user.type(await screen.findByRole('textbox', { name: /Provider name/ }), 'corp idp');
    await user.click(screen.getByRole('button', { name: 'Add provider' }));

    expect(await screen.findByText("Use only alphanumeric characters and '._-'.")).toBeVisible();
    expect(screen.getByText('Choose a metadata document.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', SAML_URL)).toEqual([]);
  });

  it('should show a taken name on the Provider name field', async () => {
    const user = userEvent.setup();
    mockApi({
      [`POST ${SAML_URL}`]: {
        status: 409,
        body: errorBody(
          'EntityAlreadyExistsException',
          'Provider with name corp-idp already exists.',
        ),
      },
    });
    renderApp('/iam/identity-providers/create');

    await user.type(await screen.findByRole('textbox', { name: /Provider name/ }), 'corp-idp');
    await user.upload(metadataInput(), new File([METADATA], 'metadata.xml', { type: 'text/xml' }));
    await user.click(screen.getByRole('button', { name: 'Add provider' }));

    expect(await screen.findByText('Provider with name corp-idp already exists.')).toBeVisible();
  });

  it('should add an OpenID Connect provider with its audience and tags', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${OIDC_URL}`]: { status: 201, body: { arn: OIDC_ARN } },
      [providerUrl(OIDC_ARN)]: { body: { identityProvider: createOidcDetail() } },
    });
    renderApp('/iam/identity-providers/create');

    await user.click(await screen.findByRole('radio', { name: /OpenID Connect/ }));
    await user.type(
      screen.getByRole('textbox', { name: /Provider URL/ }),
      'https://token.example.com',
    );
    await user.type(screen.getByRole('textbox', { name: /Audience/ }), 'app-1');
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: 'Key' }), 'team');
    await user.click(screen.getByRole('button', { name: 'Add provider' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', OIDC_URL)).toEqual([
        { url: 'https://token.example.com', audiences: ['app-1'], tags: { team: '' } },
      ]),
    );
  });

  it('should refuse an OpenID Connect URL that is not https', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp('/iam/identity-providers/create');

    await user.click(await screen.findByRole('radio', { name: /OpenID Connect/ }));
    await user.type(
      screen.getByRole('textbox', { name: /Provider URL/ }),
      'http://token.example.com',
    );
    await user.click(screen.getByRole('button', { name: 'Add provider' }));

    expect(
      await screen.findByText('The URL must begin with https:// and name a host.'),
    ).toBeVisible();
    expect(screen.getByText('Enter an audience.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', OIDC_URL)).toEqual([]);
  });
});
