import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { formatCognitoDateTime } from '../../cognito-format';
import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../../cognito-test-data';
import { createProviderSummary, providersApiUrls, providersPages } from '../providers-test-data';

const PEM = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----\n';
const providers = [
  createProviderSummary(),
  createProviderSummary({ providerName: 'my/oidc', providerType: 'OIDC' }),
  createProviderSummary({ providerName: 'lc-saml', providerType: 'SAML' }),
];

type Routes = Parameters<typeof mockApi>[0];

function mockProviders(routes: Routes = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail() } },
    [providersApiUrls.identityProviders]: { body: { identityProviders: providers } },
    ...routes,
  });
}

const downloads: Array<{ fileName: string; blob: Blob }> = [];

beforeEach(() => {
  downloads.length = 0;
  const blobs = new Map<string, Blob>();
  URL.createObjectURL = (blob: Blob | MediaSource) => {
    const url = `blob:certificate-${blobs.size}`;
    blobs.set(url, blob as Blob);
    return url;
  };
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const blob = blobs.get(this.getAttribute('href') ?? '');
    if (blob) downloads.push({ fileName: this.download, blob });
  });
});

afterEach(() => {
  // jsdom has no object URLs; the stubs above stand in for them in this file only
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('IdentityProviderListPage', () => {
  it('should list each provider with the console type name and its times', async () => {
    // Arrange
    mockProviders();

    // Act
    renderApp(providersPages.providers);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Social and custom providers' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('OpenID Connect (OIDC)')).toBeInTheDocument();
    expect(screen.getByText('SAML')).toBeInTheDocument();
    expect(screen.getAllByText(formatCognitoDateTime('2026-11-20T10:00:00.000Z'))).toHaveLength(3);
    expect(screen.getByText('(3)')).toBeInTheDocument();
  });

  it('should link each provider to its details with the name encoded', async () => {
    // Arrange
    mockProviders();

    // Act
    renderApp(providersPages.providers);

    // Assert
    expect(await screen.findByRole('link', { name: 'my/oidc' })).toHaveAttribute(
      'href',
      providersPages.provider('my/oidc'),
    );
  });

  it('should filter the providers by name', async () => {
    // Arrange
    const user = userEvent.setup();
    mockProviders();
    renderApp(providersPages.providers);
    await screen.findByRole('link', { name: 'Google' });

    // Act
    await user.type(screen.getByLabelText('Search identity providers by name'), 'saml');

    // Assert
    expect(screen.getByRole('link', { name: 'lc-saml' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Google' })).not.toBeInTheDocument();
  });

  it('should show the empty state with the add button', async () => {
    // Arrange
    mockProviders({ [providersApiUrls.identityProviders]: { body: { identityProviders: [] } } });

    // Act
    renderApp(providersPages.providers);

    // Assert
    expect(await screen.findByText('No identity providers')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Add identity provider' })).toHaveLength(2);
  });

  it('should keep Delete disabled until a provider is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockProviders();
    renderApp(providersPages.providers);
    const deleteButton = await screen.findByRole('button', { name: 'Delete' });
    expect(deleteButton).toBeDisabled();

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select Google' }));

    // Assert
    expect(deleteButton).toBeEnabled();
  });

  it('should delete the selected provider after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockProviders({
      [`DELETE ${providersApiUrls.identityProvider('my/oidc')}`]: { status: 204 },
    });
    renderApp(providersPages.providers);
    await user.click(await screen.findByRole('radio', { name: 'Select my/oidc' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete identity provider my/oidc?',
    });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Identity provider my/oidc deleted.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'DELETE', providersApiUrls.identityProvider('my/oidc')),
    ).toHaveLength(1);
  });

  it('should confirm the delete when the refreshed list no longer has the provider', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockProviders({
      [providersApiUrls.identityProviders]: () => ({
        body: { identityProviders: isDeleted ? [] : providers },
      }),
      [`DELETE ${providersApiUrls.identityProvider('my/oidc')}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(providersPages.providers);
    await user.click(await screen.findByRole('radio', { name: 'Select my/oidc' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete identity provider my/oidc?',
    });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Identity provider my/oidc deleted.')).toBeVisible();
    expect(await screen.findByText('No identity providers')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should show the signing certificate and download it as <pool id>.crt', async () => {
    // Arrange
    const user = userEvent.setup();
    mockProviders({ [providersApiUrls.signingCertificate]: { body: { certificate: PEM } } });
    renderApp(providersPages.providers);
    await user.click(await screen.findByRole('button', { name: 'View signing certificate' }));
    const dialog = await screen.findByRole('dialog', { name: 'Signing certificate' });
    expect(await within(dialog).findByLabelText('Signing certificate')).toHaveTextContent(
      'BEGIN CERTIFICATE',
    );

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Download' }));

    // Assert
    expect(downloads.map((download) => download.fileName)).toEqual([`${TEST_POOL_ID}.crt`]);
    expect(await downloads[0]?.blob.text()).toBe(PEM);
  });

  it('should show the error with a retry when the providers cannot be listed', async () => {
    // Arrange
    mockProviders({
      [providersApiUrls.identityProviders]: {
        status: 503,
        body: errorBody('EMULATOR_UNREACHABLE', 'Cannot reach the emulator.'),
      },
    });

    // Act
    renderApp(providersPages.providers);

    // Assert
    expect(await screen.findByText('Failed to load identity providers')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('should say the pool does not exist when the list answers 404', async () => {
    // Arrange
    mockProviders({
      [providersApiUrls.identityProviders]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'User pool does not exist.'),
      },
    });

    // Act
    renderApp(providersPages.providers);

    // Assert
    expect(await screen.findByText('User pool not found')).toBeInTheDocument();
  });
});
