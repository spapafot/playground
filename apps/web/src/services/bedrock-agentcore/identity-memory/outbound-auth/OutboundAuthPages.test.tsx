import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { PORTALS_API } from '../../consent-portals/consent-portals-test-data';
import { IDENTITY_API } from '../../identity/identity-test-data';
import {
  API,
  CLIENT_NAME,
  createOAuthClient,
  createOAuthClientSummary,
  TOKEN_VAULT,
  UPDATED_AT,
} from '../identity-memory-test-data';

const PAGE = '/bedrock-agentcore/outbound-auth';
/** The page also lists the API keys, the consent portals and the workload identities. */
const NO_IDENTITIES = {
  [IDENTITY_API.apiKeys]: { body: { credentialProviders: [] } },
  [IDENTITY_API.workloadIdentities]: { body: { workloadIdentities: [] } },
  [PORTALS_API.portals]: { body: { consentPortals: [] } },
};
const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/00000000-0000-0000-0000-000000000000';

describe('Outbound Auth', () => {
  describe('OutboundAuthPage', () => {
    it('should show the empty state, the token vault key and the document title', async () => {
      // Arrange
      mockApi({
        ...NO_IDENTITIES,
        [API.oauthClients]: { body: { credentialProviders: [] } },
        [API.tokenVault]: { body: { tokenVault: TOKEN_VAULT } },
      });

      // Act
      renderApp(PAGE);

      // Assert
      expect(await screen.findByText('No Outbound Auth available')).toBeVisible();
      expect(screen.getAllByRole('button', { name: 'Add Outbound Auth' })).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
      expect(screen.getByText('Inbound Auth')).toBeVisible();
      expect(await screen.findByText('AWS managed key')).toBeVisible();
      expect(document.title).toBe('Outbound Auth | Amazon Bedrock AgentCore | us-east-1');
    });

    it('should list each OAuth client with its type and provider', async () => {
      // Arrange
      mockApi({
        ...NO_IDENTITIES,
        [API.oauthClients]: {
          body: {
            credentialProviders: [
              createOAuthClientSummary(),
              createOAuthClientSummary({
                name: 'lc-okta',
                arn: 'arn:aws:bedrock-agentcore:us-east-1:000000000000:token-vault/default/oauth2credentialprovider/lc-okta',
                vendor: 'OktaOauth2',
              }),
            ],
          },
        },
        [API.tokenVault]: { body: { tokenVault: TOKEN_VAULT } },
      });

      // Act
      renderApp(PAGE);

      // Assert
      const link = await screen.findByRole('link', { name: CLIENT_NAME });
      expect(link).toHaveAttribute('href', `${PAGE}/oauth-clients/${CLIENT_NAME}`);
      const row = within(screen.getByRole('row', { name: /lc-google/ }));
      expect(row.getByText('OAuth client')).toBeInTheDocument();
      expect(row.getByText('Google')).toBeInTheDocument();
      expect(within(screen.getByRole('row', { name: /lc-okta/ })).getByText('Okta')).toBeVisible();
      expect(screen.queryByRole('columnheader', { name: 'Total fetches' })).toBeNull();
    });

    it('should open the Add OAuth client form from the Add Outbound Auth menu', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...NO_IDENTITIES,
        [API.oauthClients]: { body: { credentialProviders: [] } },
        [API.tokenVault]: { body: { tokenVault: TOKEN_VAULT } },
      });
      renderApp(PAGE);
      const [menuButton] = await screen.findAllByRole('button', { name: 'Add Outbound Auth' });

      // Act
      await user.click(menuButton as HTMLElement);
      await user.click(await screen.findByRole('menuitem', { name: 'OAuth client' }));

      // Assert
      expect(
        await screen.findByRole('heading', { name: 'Add OAuth client', level: 1 }),
      ).toBeVisible();
    });

    it('should delete the selected client after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        ...NO_IDENTITIES,
        [API.oauthClients]: () => ({
          body: { credentialProviders: isDeleted ? [] : [createOAuthClientSummary()] },
        }),
        [API.tokenVault]: { body: { tokenVault: TOKEN_VAULT } },
        [`DELETE ${API.oauthClient(CLIENT_NAME)}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(PAGE);
      await user.click(await screen.findByRole('radio', { name: `Select ${CLIENT_NAME}` }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: `Delete ${CLIENT_NAME}?` });
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`OAuth client ${CLIENT_NAME} deleted.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', API.oauthClient(CLIENT_NAME))).toHaveLength(1);
    });

    it('should set a customer managed key on the token vault', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...NO_IDENTITIES,
        [API.oauthClients]: { body: { credentialProviders: [] } },
        [`GET ${API.tokenVault}`]: { body: { tokenVault: TOKEN_VAULT } },
        [`PUT ${API.tokenVault}`]: {
          body: {
            tokenVault: { ...TOKEN_VAULT, keyType: 'CustomerManagedKey', kmsKeyArn: KMS_KEY_ARN },
          },
        },
      });
      renderApp(PAGE);
      await screen.findByText('AWS managed key');

      // Act
      // The second Edit is the token vault's; the first edits the selected OAuth client
      const [, editKey] = screen.getAllByRole('button', { name: 'Edit' });
      await user.click(editKey as HTMLElement);
      const dialog = await screen.findByRole('dialog', { name: 'Edit KMS key (Token vault)' });
      await user.click(within(dialog).getByRole('radio', { name: /Use a customer managed key/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      expect(within(dialog).getByText(/Enter a KMS key ARN/)).toBeVisible();
      fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: KMS_KEY_ARN } });
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Token vault KMS key updated.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', API.tokenVault)).toEqual([
        {
          keyType: 'CustomerManagedKey',
          kmsKeyArn: KMS_KEY_ARN,
          loaded: { keyType: 'ServiceManagedKey', kmsKeyArn: null },
        },
      ]);
    });

    it('should show the new key in the dialog when it was changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const otherKeyArn = `${KMS_KEY_ARN}-other`;
      const after = { ...TOKEN_VAULT, keyType: 'CustomerManagedKey', kmsKeyArn: otherKeyArn };
      const fetchMock = mockApi({
        ...NO_IDENTITIES,
        [API.oauthClients]: { body: { credentialProviders: [] } },
        ...changedElsewhere({
          read: `GET ${API.tokenVault}`,
          save: `PUT ${API.tokenVault}`,
          before: { tokenVault: TOKEN_VAULT },
          after: { tokenVault: after },
          saved: { status: 200, body: { tokenVault: after } },
        }),
      });
      renderApp(PAGE);
      await screen.findByText('AWS managed key');
      const [, editKey] = screen.getAllByRole('button', { name: 'Edit' });
      await user.click(editKey as HTMLElement);
      const dialog = await screen.findByRole('dialog', { name: 'Edit KMS key (Token vault)' });
      await user.click(within(dialog).getByRole('radio', { name: /Use a customer managed key/ }));
      fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: KMS_KEY_ARN } });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      expect(await within(dialog).findByText(/now uses the key .*-other/)).toBeVisible();
      expect(within(dialog).getByRole('textbox')).toHaveValue(KMS_KEY_ARN);
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Token vault KMS key updated.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', API.tokenVault).at(-1)).toEqual({
        keyType: 'CustomerManagedKey',
        kmsKeyArn: KMS_KEY_ARN,
        loaded: { keyType: 'CustomerManagedKey', kmsKeyArn: otherKeyArn },
      });
    });
  });

  describe('AddOAuthClientPage', () => {
    it('should add a Google client with its credentials', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`POST ${API.oauthClients}`]: {
          status: 201,
          body: { credentialProvider: createOAuthClient() },
        },
        [API.oauthClient(CLIENT_NAME)]: { body: { credentialProvider: createOAuthClient() } },
      });
      renderApp(`${PAGE}/oauth-clients/create`);

      // Act
      await user.type(await screen.findByPlaceholderText('Enter a name'), CLIENT_NAME);
      await user.type(screen.getByPlaceholderText('Enter the client ID'), 'lc-client-id');
      await user.type(screen.getByPlaceholderText('Enter the client secret'), 'lc-secret');
      await user.click(screen.getByRole('button', { name: 'Add OAuth client' }));

      // Assert
      expect(await screen.findByText(`OAuth client ${CLIENT_NAME} added.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.oauthClients)).toEqual([
        {
          name: CLIENT_NAME,
          vendor: 'GoogleOauth2',
          clientId: 'lc-client-id',
          clientSecret: 'lc-secret',
        },
      ]);
      await waitFor(() =>
        expect(document.title).toBe(`${CLIENT_NAME} | Amazon Bedrock AgentCore | us-east-1`),
      );
    });

    it('should send a custom provider with its manual configuration', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`POST ${API.oauthClients}`]: {
          status: 201,
          body: { credentialProvider: createOAuthClient() },
        },
        [API.oauthClient(CLIENT_NAME)]: { body: { credentialProvider: createOAuthClient() } },
      });
      renderApp(`${PAGE}/oauth-clients/create`);
      await user.type(await screen.findByPlaceholderText('Enter a name'), CLIENT_NAME);
      await user.click(screen.getByRole('button', { name: /Provider/ }));
      await user.click(await screen.findByRole('option', { name: 'Custom provider' }));
      await user.type(screen.getByPlaceholderText('Enter the client ID'), 'id');
      await user.type(screen.getByPlaceholderText('Enter the client secret'), 'secret');
      await user.click(screen.getByRole('radio', { name: /Manual configuration/ }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Add OAuth client' }));
      expect(screen.getByText('Enter the issuer.')).toBeVisible();
      await user.type(screen.getByPlaceholderText('https://<issuer>'), 'https://idp.example.com');
      await user.type(
        screen.getByPlaceholderText('https://<issuer>/authorize'),
        'https://idp.example.com/authorize',
      );
      await user.type(
        screen.getByPlaceholderText('https://<issuer>/token'),
        'https://idp.example.com/token',
      );
      await user.click(screen.getByRole('button', { name: 'Add OAuth client' }));

      // Assert
      await screen.findByText(`OAuth client ${CLIENT_NAME} added.`);
      expect(getRequestBodies(fetchMock, 'POST', API.oauthClients)).toEqual([
        {
          name: CLIENT_NAME,
          vendor: 'CustomOauth2',
          clientId: 'id',
          clientSecret: 'secret',
          authorizationServerMetadata: {
            issuer: 'https://idp.example.com',
            authorizationEndpoint: 'https://idp.example.com/authorize',
            tokenEndpoint: 'https://idp.example.com/token',
          },
        },
      ]);
    });

    it('should not send a form with an invalid name', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({});
      renderApp(`${PAGE}/oauth-clients/create`);

      // Act
      await user.type(await screen.findByPlaceholderText('Enter a name'), 'bad name');
      await user.click(screen.getByRole('button', { name: 'Add OAuth client' }));

      // Assert
      expect(screen.getAllByText(/letters, numbers, hyphens/).length).toBeGreaterThan(0);
      expect(screen.getByText('Enter the client ID.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.oauthClients)).toHaveLength(0);
    });
  });

  describe('OAuthClientDetailsPage', () => {
    it('should show the client details without the secret', async () => {
      // Arrange
      mockApi({
        [API.oauthClient(CLIENT_NAME)]: { body: { credentialProvider: createOAuthClient() } },
      });

      // Act
      renderApp(`${PAGE}/oauth-clients/${CLIENT_NAME}`);

      // Assert
      expect(await screen.findByText('lc-client-id')).toBeVisible();
      expect(screen.getByText('Ready')).toBeVisible();
      expect(screen.getByText('Google')).toBeVisible();
      expect(
        screen.getByText('https://accounts.google.com/.well-known/openid-configuration'),
      ).toBeVisible();
      expect(screen.getByText('Client secret ARN')).toBeVisible();
      expect(screen.queryByText('Callback URL')).toBeNull();
    });

    it('should show the not found state for a missing client', async () => {
      // Arrange
      mockApi({});

      // Act
      renderApp(`${PAGE}/oauth-clients/missing`);

      // Assert
      expect(await screen.findByText('OAuth client not found')).toBeVisible();
    });
  });

  describe('EditOAuthClientPage', () => {
    const EDIT_PAGE = `${PAGE}/oauth-clients/${CLIENT_NAME}/edit`;
    const READ = `GET ${API.oauthClient(CLIENT_NAME)}`;
    const UPDATE = `PUT ${API.oauthClient(CLIENT_NAME)}`;

    it('should send the credentials with the secret entered again', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [READ]: { body: { credentialProvider: createOAuthClient() } },
        [UPDATE]: { body: { credentialProvider: createOAuthClient() } },
      });
      renderApp(EDIT_PAGE);
      const clientId = await screen.findByPlaceholderText('Enter the client ID');
      expect(clientId).toHaveValue('lc-client-id');

      // Act
      await user.clear(clientId);
      await user.type(clientId, 'lc-client-2');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(screen.getByText('Enter the client secret.')).toBeVisible();
      await user.type(screen.getByPlaceholderText('Enter the client secret'), 'new-secret');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`OAuth client ${CLIENT_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', API.oauthClient(CLIENT_NAME))).toEqual([
        {
          vendor: 'GoogleOauth2',
          clientId: 'lc-client-2',
          clientSecret: 'new-secret',
          loaded: { updatedAt: UPDATED_AT },
        },
      ]);
    });

    it('should send nothing when nothing was changed, also without the secret', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [READ]: { body: { credentialProvider: createOAuthClient() } },
      });
      renderApp(EDIT_PAGE);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByRole('heading', { name: 'OAuth client details' })).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', API.oauthClient(CLIENT_NAME))).toHaveLength(0);
    });

    it('should name the settings of a custom provider that the form cannot change', async () => {
      // Arrange
      mockApi({
        [READ]: {
          body: {
            credentialProvider: createOAuthClient({
              vendor: 'CustomOauth2',
              otherSettings: ['tokenRefreshConfig', 'responseTypes'],
            }),
          },
        },
      });

      // Act
      renderApp(EDIT_PAGE);

      // Assert
      expect(await screen.findByText(/token refresh, response types. Saving keeps/)).toBeVisible();
    });

    it('should keep what was typed when the client was changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const changedAt = '2026-11-20T22:00:00.000Z';
      const after = createOAuthClient({ clientId: 'lc-elsewhere', updatedAt: changedAt });
      const fetchMock = mockApi(
        changedElsewhere({
          read: READ,
          save: UPDATE,
          before: { credentialProvider: createOAuthClient() },
          after: { credentialProvider: after },
          saved: { status: 200, body: { credentialProvider: after } },
        }),
      );
      renderApp(EDIT_PAGE);
      const secret = await screen.findByPlaceholderText('Enter the client secret');
      await user.type(secret, 'new-secret');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(
        await screen.findByText('The OAuth client changed since you opened this page'),
      ).toBeVisible();
      expect(secret).toHaveValue('new-secret');
      expect(screen.getByPlaceholderText('Enter the client ID')).toHaveValue('lc-client-id');
      expect(screen.getByText('Client ID: lc-elsewhere')).toBeVisible();
      expect(screen.getByText(/Saving again stores the one you entered/)).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText(`OAuth client ${CLIENT_NAME} updated.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', API.oauthClient(CLIENT_NAME))).toMatchObject([
        { clientId: 'lc-client-id', loaded: { updatedAt: UPDATED_AT } },
        { clientId: 'lc-client-id', loaded: { updatedAt: changedAt } },
      ]);
    });
  });
});
