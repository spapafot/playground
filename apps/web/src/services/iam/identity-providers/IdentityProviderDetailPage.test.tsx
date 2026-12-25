import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { PEM_MESSAGES } from '../../../components/pem';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createOidcDetail,
  createSamlDetail,
  OIDC_ARN,
  providerPage,
  providerUrl,
  SAML_ARN,
} from './identity-providers-test-data';

describe('IdentityProviderDetailPage', () => {
  it('should show the not-found state for a provider opened by URL that does not exist', async () => {
    mockApi({
      [providerUrl(SAML_ARN)]: {
        status: 404,
        body: errorBody('NOT_FOUND', 'The provider cannot be found.'),
      },
    });

    renderApp(providerPage(SAML_ARN));

    expect(await screen.findByText('Identity provider not found')).toBeVisible();
  });

  describe('SAML provider', () => {
    it('should show the summary, metadata and encryption settings', async () => {
      mockApi({ [providerUrl(SAML_ARN)]: { body: { identityProvider: createSamlDetail() } } });

      renderApp(providerPage(SAML_ARN));

      expect(await screen.findByRole('heading', { level: 1, name: 'corp-idp' })).toBeVisible();
      expect(screen.getByText(SAML_ARN)).toBeVisible();
      expect(screen.getByRole('button', { name: 'Download metadata' })).toBeVisible();
      expect(screen.getByText('No private keys')).toBeVisible();
    });

    it('should offer Required encryption only once the provider has a private key', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`GET ${providerUrl(SAML_ARN)}`]: {
          body: {
            identityProvider: createSamlDetail({
              privateKeys: [{ keyId: 'KEY1', timestamp: null }],
            }),
          },
        },
        [`PATCH ${providerUrl(SAML_ARN, '/encryption')}`]: { status: 204 },
      });
      renderApp(providerPage(SAML_ARN));

      await user.click(await screen.findByRole('button', { name: 'Edit assertion encryption' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('radio', { name: /Required/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PATCH', providerUrl(SAML_ARN, '/encryption'))).toEqual([
          { assertionEncryptionMode: 'Required' },
        ]),
      );
    });

    it('should refuse a certificate file as a private key before sending it', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`GET ${providerUrl(SAML_ARN)}`]: { body: { identityProvider: createSamlDetail() } },
      });
      renderApp(providerPage(SAML_ARN));
      await user.click(await screen.findByRole('button', { name: 'Add private key' }));
      const dialogElement = await screen.findByRole('dialog', { name: 'Add private key' });
      const dialog = within(dialogElement);
      const certificate =
        '-----BEGIN CERTIFICATE-----\nMIIBszCCAVmgAwIBAgIU\n-----END CERTIFICATE-----\n';
      await user.upload(
        dialogElement.querySelector<HTMLInputElement>('input[type="file"]')!,
        new File([certificate], 'cert.pem', { type: 'application/x-pem-file' }),
      );

      // Act
      await user.click(dialog.getByRole('button', { name: 'Add private key' }));

      // Assert
      expect(await dialog.findByText(PEM_MESSAGES.privateKey)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', providerUrl(SAML_ARN, '/encryption'))).toEqual(
        [],
      );
    });

    it('should show what the API found in the private key at its field', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [`GET ${providerUrl(SAML_ARN)}`]: { body: { identityProvider: createSamlDetail() } },
        [`PATCH ${providerUrl(SAML_ARN, '/encryption')}`]: {
          status: 400,
          body: errorBody('VALIDATION_ERROR', `addPrivateKey: ${PEM_MESSAGES.privateKey}`),
        },
      });
      renderApp(providerPage(SAML_ARN));
      await user.click(await screen.findByRole('button', { name: 'Add private key' }));
      const dialogElement = await screen.findByRole('dialog', { name: 'Add private key' });
      const privateKey = '-----BEGIN PRIVATE KEY-----\nMIIB\n-----END PRIVATE KEY-----\n';
      const fileInput = dialogElement.querySelector<HTMLInputElement>('input[type="file"]')!;
      await user.upload(
        fileInput,
        new File([privateKey], 'key.pem', { type: 'application/x-pem-file' }),
      );

      // Act
      await user.click(within(dialogElement).getByRole('button', { name: 'Add private key' }));

      // Assert
      expect(await within(dialogElement).findByText(PEM_MESSAGES.privateKey)).toBeVisible();
      await waitFor(() => expect(fileInput).toHaveFocus());
      expect(screen.queryByText('Failed to add the private key')).not.toBeInTheDocument();
    });

    it('should keep Required disabled without a private key', async () => {
      const user = userEvent.setup();
      mockApi({ [providerUrl(SAML_ARN)]: { body: { identityProvider: createSamlDetail() } } });
      renderApp(providerPage(SAML_ARN));

      await user.click(await screen.findByRole('button', { name: 'Edit assertion encryption' }));

      expect(
        within(await screen.findByRole('dialog')).getByRole('radio', { name: /Required/ }),
      ).toBeDisabled();
    });
  });

  describe('OpenID Connect provider', () => {
    it('should add an audience', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`GET ${providerUrl(OIDC_ARN)}`]: { body: { identityProvider: createOidcDetail() } },
        [`POST ${providerUrl(OIDC_ARN, '/audiences')}`]: { status: 204 },
      });
      renderApp(providerPage(OIDC_ARN));

      await user.click(await screen.findByRole('button', { name: 'Add audience' }));
      const dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByRole('textbox', { name: /Audience/ }), 'app-2');
      await user.click(within(dialog).getByRole('button', { name: 'Add audience' }));

      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', providerUrl(OIDC_ARN, '/audiences'))).toEqual([
          { audience: 'app-2' },
        ]),
      );
      expect(await screen.findByText('Audience app-2 added.')).toBeVisible();
    });

    it('should check each thumbprint before saving them', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`GET ${providerUrl(OIDC_ARN)}`]: { body: { identityProvider: createOidcDetail() } },
        [`PUT ${providerUrl(OIDC_ARN, '/thumbprints')}`]: { status: 204 },
      });
      renderApp(providerPage(OIDC_ARN));

      await user.click(await screen.findByRole('button', { name: 'Manage thumbprints' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Add thumbprint' }));
      fireEvent.change(within(dialog).getByRole('textbox', { name: 'Thumbprint 2' }), {
        target: { value: 'not-hex' },
      });
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      expect(within(dialog).getByText('A thumbprint is 40 hexadecimal characters.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', providerUrl(OIDC_ARN, '/thumbprints'))).toEqual([]);

      fireEvent.change(within(dialog).getByRole('textbox', { name: 'Thumbprint 2' }), {
        target: { value: 'B'.repeat(40) },
      });
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PUT', providerUrl(OIDC_ARN, '/thumbprints'))).toEqual([
          { thumbprints: ['a'.repeat(40), 'b'.repeat(40)], loaded: ['a'.repeat(40)] },
        ]),
      );
    });
  });
});
