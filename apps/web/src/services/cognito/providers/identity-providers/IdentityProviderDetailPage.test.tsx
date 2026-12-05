import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail } from '../../cognito-test-data';
import {
  createGoogleProvider,
  createProviderSummary,
  createSamlProvider,
  providersApiUrls,
  providersPages,
  SAML_METADATA,
} from '../providers-test-data';

type Routes = Parameters<typeof mockApi>[0];

function mockProvider(routes: Routes = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    [providersApiUrls.identityProvider('Google')]: {
      body: { identityProvider: createGoogleProvider() },
    },
    [providersApiUrls.identityProviders]: {
      body: { identityProviders: [createProviderSummary()] },
    },
    ...routes,
  });
}

describe('IdentityProviderDetailPage', () => {
  it('should show the provider information with the client secret masked', async () => {
    // Arrange
    mockProvider();

    // Act
    renderApp(providersPages.provider('Google'));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: /Google/ })).toBeInTheDocument();
    expect(await screen.findByText('Client ID')).toBeInTheDocument();
    expect(screen.getByText('gid')).toBeInTheDocument();
    expect(screen.getByText('Client secret')).toBeInTheDocument();
    expect(screen.getByText('********')).toBeInTheDocument();
    expect(screen.queryByText('gsecret')).not.toBeInTheDocument();
    expect(screen.getByText('profile email openid')).toBeInTheDocument();
    expect(screen.getByText('Authorization endpoint')).toBeInTheDocument();
  });

  it('should list the attribute mapping with the default username mapping', async () => {
    // Arrange
    mockProvider();

    // Act
    renderApp(providersPages.provider('Google'));

    // Assert
    expect(await screen.findByText('Attribute mapping')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Google attribute' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'username' })).toBeInTheDocument();
    expect(screen.getByText('sub')).toBeInTheDocument();
  });

  it('should show a SAML provider metadata document in its own block', async () => {
    // Arrange
    mockProvider({
      [providersApiUrls.identityProvider('lc-saml')]: {
        body: { identityProvider: createSamlProvider({ idpIdentifiers: ['example.com'] }) },
      },
    });

    // Act
    renderApp(providersPages.provider('lc-saml'));

    // Assert
    expect(await screen.findByLabelText('Metadata document')).toHaveTextContent(SAML_METADATA);
    expect(screen.getByText('example.com')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'SAML attribute' })).toBeInTheDocument();
  });

  it('should open the edit page from Edit', async () => {
    // Arrange
    const user = userEvent.setup();
    mockProvider();
    renderApp(providersPages.provider('Google'));
    await screen.findByText('Client ID');

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: /Edit identity provider/ }),
    ).toBeInTheDocument();
  });

  it('should delete the provider and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockProvider({
      [`DELETE ${providersApiUrls.identityProvider('Google')}`]: { status: 204 },
    });
    renderApp(providersPages.provider('Google'));
    await screen.findByText('Client ID');
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete identity provider Google?' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Identity provider Google deleted.')).toBeVisible();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Social and custom providers' }),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'DELETE', providersApiUrls.identityProvider('Google')),
    ).toHaveLength(1);
  });

  it('should say the provider does not exist when it answers 404', async () => {
    // Arrange
    mockProvider({
      [providersApiUrls.identityProvider('Nope')]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Identity provider Nope does not exist.'),
      },
    });

    // Act
    renderApp(providersPages.provider('Nope'));

    // Assert
    expect(await screen.findByText('Identity provider not found')).toBeInTheDocument();
  });
});
