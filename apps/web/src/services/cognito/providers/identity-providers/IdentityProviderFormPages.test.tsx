import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cognitoApiUrls, createUserPoolDetail } from '../../cognito-test-data';
import type { SchemaAttribute } from '../../cognito-types';
import {
  createGoogleProvider,
  createOidcProvider,
  createProviderSummary,
  providersApiUrls,
  providersPages,
  SAML_METADATA,
} from '../providers-test-data';

type Routes = Parameters<typeof mockApi>[0];

function attribute(name: string, mutable = true): SchemaAttribute {
  return {
    name,
    dataType: 'String',
    required: false,
    mutable,
    developerOnly: false,
    minimum: null,
    maximum: null,
  };
}

const POOL = createUserPoolDetail({
  schemaAttributes: [
    attribute('sub', false),
    attribute('email'),
    attribute('name'),
    attribute('custom:department'),
  ],
});

function mockForm(routes: Routes = {}) {
  return mockApi({
    [cognitoApiUrls.userPool()]: { body: { userPool: POOL } },
    [providersApiUrls.identityProviders]: { body: { identityProviders: [] } },
    ...routes,
  });
}

async function addMapping(
  user: ReturnType<typeof userEvent.setup>,
  row: number,
  userPoolAttribute: string,
  providerAttribute: string,
  attributeLabel: string,
): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Add another attribute' }));
  await user.click(screen.getByRole('button', { name: new RegExp(`User pool attribute ${row}`) }));
  await user.click(await screen.findByRole('option', { name: userPoolAttribute }));
  await user.type(screen.getByLabelText(`${attributeLabel} ${row}`), providerAttribute);
}

describe('AddIdentityProviderPage', () => {
  it('should add Google with its default scopes and an attribute mapping', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockForm({
      [`POST ${providersApiUrls.identityProviders}`]: {
        status: 201,
        body: { identityProvider: createGoogleProvider() },
      },
    });
    renderApp(providersPages.addProvider);
    await user.type(await screen.findByLabelText('Client ID'), 'gid');
    await user.type(screen.getByLabelText('Client secret'), 'gsecret');
    await addMapping(user, 1, 'email', 'email', 'Google attribute');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add identity provider' }));

    // Assert
    expect(await screen.findByText('Identity provider Google added.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', providersApiUrls.identityProviders)).toEqual([
      {
        providerType: 'Google',
        providerName: 'Google',
        providerDetails: {
          client_id: 'gid',
          client_secret: 'gsecret',
          authorize_scopes: 'profile email openid',
        },
        attributeMapping: { email: 'email' },
        idpIdentifiers: [],
      },
    ]);
  });

  it('should offer only mutable attributes other than sub, once each', async () => {
    // Arrange
    const user = userEvent.setup();
    mockForm();
    renderApp(providersPages.addProvider);
    await screen.findByLabelText('Client ID');
    await addMapping(user, 1, 'email', 'email', 'Google attribute');
    await user.click(screen.getByRole('button', { name: 'Add another attribute' }));

    // Act
    await user.click(screen.getByRole('button', { name: /User pool attribute 2/ }));

    // Assert
    expect(await screen.findByRole('option', { name: 'custom:department' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'name' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'email' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'sub' })).not.toBeInTheDocument();
  });

  it('should disable the tiles of social providers the pool already has', async () => {
    // Arrange
    mockForm({
      [providersApiUrls.identityProviders]: {
        body: { identityProviders: [createProviderSummary()] },
      },
    });

    // Act
    renderApp(providersPages.addProvider);

    // Assert
    expect(await screen.findByRole('radio', { name: /^Google/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /^Facebook/ })).toBeChecked();
    expect(screen.getByLabelText('Authorized scopes')).toHaveValue('public_profile,email');
  });

  it('should show the required fields before calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockForm();
    renderApp(providersPages.addProvider);
    await screen.findByLabelText('Client ID');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add identity provider' }));

    // Assert
    expect(screen.getByText('Enter a client ID.')).toBeVisible();
    expect(screen.getByText('Enter a client secret.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', providersApiUrls.identityProviders)).toEqual([]);
  });

  it('should add Sign in with Apple with its team, key and private key', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockForm({
      [`POST ${providersApiUrls.identityProviders}`]: {
        status: 201,
        body: {
          identityProvider: createGoogleProvider({
            providerName: 'SignInWithApple',
            providerType: 'SignInWithApple',
          }),
        },
      },
    });
    renderApp(providersPages.addProvider);
    await user.click(await screen.findByRole('radio', { name: /^Sign in with Apple/ }));
    await user.type(screen.getByLabelText('Services ID'), 'com.example.web');
    await user.type(screen.getByLabelText('Team ID'), 'TEAM123');
    await user.type(screen.getByLabelText('Key ID'), 'KEY123');
    // The label names the text box only, not also the file input next to it
    fireEvent.change(screen.getByLabelText('Private key'), {
      target: { value: '-----BEGIN PRIVATE KEY-----\nMIGT\n-----END PRIVATE KEY-----' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Add identity provider' }));

    // Assert
    expect(await screen.findByText('Identity provider SignInWithApple added.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', providersApiUrls.identityProviders)).toEqual([
      expect.objectContaining({
        providerType: 'SignInWithApple',
        providerName: 'SignInWithApple',
        providerDetails: {
          client_id: 'com.example.web',
          team_id: 'TEAM123',
          key_id: 'KEY123',
          private_key: '-----BEGIN PRIVATE KEY-----\nMIGT\n-----END PRIVATE KEY-----',
          authorize_scopes: 'email name',
        },
      }),
    ]);
  });

  it('should add an OIDC provider with manual endpoints and an identifier', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockForm({
      [`POST ${providersApiUrls.identityProviders}`]: {
        status: 201,
        body: { identityProvider: createOidcProvider() },
      },
    });
    renderApp(providersPages.addProvider);
    await user.click(await screen.findByRole('radio', { name: /^OpenID Connect/ }));
    await user.type(screen.getByLabelText('Provider name'), 'lc-oidc');
    await user.type(screen.getByLabelText('Client ID'), 'oid');
    await user.type(screen.getByLabelText('Client secret'), 'osecret');
    await user.click(screen.getByRole('radio', { name: /POST/ }));
    await user.click(screen.getByRole('radio', { name: /Manual input/ }));
    await user.type(screen.getByLabelText('Issuer URL'), 'https://issuer.example.com');
    await user.type(
      screen.getByLabelText('Authorization endpoint'),
      'https://issuer.example.com/a',
    );
    await user.type(screen.getByLabelText('Token endpoint'), 'https://issuer.example.com/t');
    await user.type(screen.getByLabelText('UserInfo endpoint'), 'https://issuer.example.com/u');
    await user.type(screen.getByLabelText('Jwks_uri endpoint'), 'https://issuer.example.com/j');
    await user.click(screen.getByRole('button', { name: 'Add identifier' }));
    await user.type(screen.getByLabelText('Identifier 1'), 'example.com');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add identity provider' }));

    // Assert
    expect(await screen.findByText('Identity provider lc-oidc added.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', providersApiUrls.identityProviders)).toEqual([
      {
        providerType: 'OIDC',
        providerName: 'lc-oidc',
        providerDetails: {
          client_id: 'oid',
          client_secret: 'osecret',
          authorize_scopes: 'openid',
          attributes_request_method: 'POST',
          oidc_issuer: 'https://issuer.example.com',
          authorize_url: 'https://issuer.example.com/a',
          token_url: 'https://issuer.example.com/t',
          attributes_url: 'https://issuer.example.com/u',
          jwks_uri: 'https://issuer.example.com/j',
        },
        attributeMapping: {},
        idpIdentifiers: ['example.com'],
      },
    ]);
  });

  it('should refuse an OIDC name with a space and an http issuer', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockForm();
    renderApp(providersPages.addProvider);
    await user.click(await screen.findByRole('radio', { name: /^OpenID Connect/ }));
    await user.type(screen.getByLabelText('Provider name'), 'my idp');
    await user.type(screen.getByLabelText('Issuer URL'), 'http://issuer.example.com');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add identity provider' }));

    // Assert
    expect(screen.getByText('Use 3-32 characters without spaces or underscores.')).toBeVisible();
    expect(screen.getByText('Enter a URL that starts with https://.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', providersApiUrls.identityProviders)).toEqual([]);
  });

  it('should add a SAML provider from a pasted metadata document', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockForm({
      [`POST ${providersApiUrls.identityProviders}`]: {
        status: 201,
        body: { identityProvider: createOidcProvider({ providerName: 'lc-saml' }) },
      },
    });
    renderApp(providersPages.addProvider);
    await user.click(await screen.findByRole('radio', { name: /^SAML/ }));
    await user.type(screen.getByLabelText('Provider name'), 'lc-saml');
    fireEvent.change(screen.getByPlaceholderText('<md:EntityDescriptor ...>'), {
      target: { value: SAML_METADATA },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Add identity provider' }));

    // Assert
    expect(await screen.findByText('Identity provider lc-saml added.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', providersApiUrls.identityProviders)).toEqual([
      {
        providerType: 'SAML',
        providerName: 'lc-saml',
        providerDetails: { MetadataFile: SAML_METADATA },
        attributeMapping: {},
        idpIdentifiers: [],
      },
    ]);
  });

  it('should read the SAML metadata document from a chosen file', async () => {
    // Arrange
    const user = userEvent.setup();
    mockForm();
    renderApp(providersPages.addProvider);
    await user.click(await screen.findByRole('radio', { name: /^SAML/ }));
    const file = new File([SAML_METADATA], 'metadata.xml', { type: 'text/xml' });

    // Act
    await user.upload(screen.getByLabelText('Choose a metadata document'), file);

    // Assert
    expect(await screen.findByDisplayValue(SAML_METADATA)).toBeInTheDocument();
  });

  it('should send a SAML metadata URL instead of a file', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockForm({
      [`POST ${providersApiUrls.identityProviders}`]: {
        status: 201,
        body: { identityProvider: createOidcProvider({ providerName: 'lc-saml' }) },
      },
    });
    renderApp(providersPages.addProvider);
    await user.click(await screen.findByRole('radio', { name: /^SAML/ }));
    await user.type(screen.getByLabelText('Provider name'), 'lc-saml');
    await user.click(screen.getByRole('radio', { name: 'Enter metadata document endpoint URL' }));
    await user.type(
      screen.getByLabelText('Metadata document endpoint URL'),
      'https://idp.example.com/metadata',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Add identity provider' }));

    // Assert
    await screen.findByText('Identity provider lc-saml added.');
    expect(getRequestBodies(fetchMock, 'POST', providersApiUrls.identityProviders)).toEqual([
      expect.objectContaining({
        providerDetails: { MetadataURL: 'https://idp.example.com/metadata' },
      }),
    ]);
  });

  it('should show a duplicate name under the provider name', async () => {
    // Arrange
    const user = userEvent.setup();
    mockForm({
      [`POST ${providersApiUrls.identityProviders}`]: {
        status: 409,
        body: errorBody('DuplicateProviderException', 'lc-saml already exists.'),
      },
    });
    renderApp(providersPages.addProvider);
    await user.click(await screen.findByRole('radio', { name: /^SAML/ }));
    await user.type(screen.getByLabelText('Provider name'), 'lc-saml');
    fireEvent.change(screen.getByPlaceholderText('<md:EntityDescriptor ...>'), {
      target: { value: SAML_METADATA },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Add identity provider' }));

    // Assert
    expect(
      await screen.findByText('An identity provider named lc-saml already exists.'),
    ).toBeVisible();
  });
});

describe('EditIdentityProviderPage', () => {
  it('should save the changed secret and mappings without the username mapping', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockForm({
      [providersApiUrls.identityProvider('Google')]: {
        body: { identityProvider: createGoogleProvider() },
      },
      [`PUT ${providersApiUrls.identityProvider('Google')}`]: {
        body: { identityProvider: createGoogleProvider() },
      },
    });
    renderApp(providersPages.editProvider('Google'));
    const secret = await screen.findByLabelText('Client secret');
    expect(secret).toHaveValue('');
    expect(
      screen.getByText('Leave this field empty to keep the current client secret.'),
    ).toBeVisible();
    expect(screen.getByLabelText('Client ID')).toHaveValue('gid');
    expect(screen.getByDisplayValue('username')).toHaveAttribute('readonly');
    await user.type(secret, 'new-secret');
    await addMapping(user, 2, 'name', 'name', 'Google attribute');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Identity provider Google updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', providersApiUrls.identityProvider('Google'))).toEqual(
      [
        {
          providerType: 'Google',
          providerDetails: { client_secret: 'new-secret' },
          attributeMapping: { email: 'email', name: 'name' },
          loaded: {
            providerDetails: createGoogleProvider().providerDetails,
            attributeMapping: { username: 'sub', email: 'email' },
          },
        },
      ],
    );
  });

  it('should ask for the secret of another client ID before it saves', async () => {
    // Arrange
    const user = userEvent.setup();
    const saveUrl = providersApiUrls.identityProvider('Google');
    const fetchMock = mockForm({
      [saveUrl]: { body: { identityProvider: createGoogleProvider() } },
    });
    renderApp(providersPages.editProvider('Google'));
    await user.type(await screen.findByLabelText('Client ID'), '-2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Enter the client secret that belongs to this client ID.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)).toEqual([]);
  });

  it('should replace a mapping that was changed elsewhere only with the second save', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = providersApiUrls.identityProvider('Google');
    const provider = createGoogleProvider();
    const changed = createGoogleProvider({
      attributeMapping: { username: 'sub', email: 'email', nickname: 'name' },
    });
    const fetchMock = mockForm(
      changedElsewhere({
        read: url,
        save: `PUT ${url}`,
        before: { identityProvider: provider },
        after: { identityProvider: changed },
        saved: { body: { identityProvider: provider } },
      }),
    );
    renderApp(providersPages.editProvider('Google'));
    await user.type(await screen.findByLabelText('Client secret'), 'new-secret');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('The identity provider Google changed since you opened this page'),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Identity provider Google updated.')).toBeVisible();
    const secondSave = getRequestBodies(fetchMock, 'PUT', url)[1];
    expect(secondSave).toEqual({
      providerType: 'Google',
      providerDetails: { client_secret: 'new-secret' },
      attributeMapping: { email: 'email' },
      loaded: {
        providerDetails: changed.providerDetails,
        attributeMapping: changed.attributeMapping,
      },
    });
  });

  it('should take over a client that was replaced elsewhere with its stored secret', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = providersApiUrls.identityProvider('Google');
    const provider = createGoogleProvider();
    const changed = createGoogleProvider({
      providerDetails: { ...provider.providerDetails, client_id: 'gid-elsewhere' },
    });
    const fetchMock = mockForm(
      changedElsewhere({
        read: url,
        save: `PUT ${url}`,
        before: { identityProvider: provider },
        after: { identityProvider: changed },
        saved: { body: { identityProvider: changed } },
      }),
    );
    renderApp(providersPages.editProvider('Google'));
    await user.type(await screen.findByLabelText('Authorized scopes'), ' phone');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(
        /This page shows the new client ID now, and the stored client secret stays/,
      ),
    ).toBeVisible();
    expect(screen.getByLabelText('Client ID')).toHaveValue('gid-elsewhere');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Identity provider Google updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', url)[1]).toEqual({
      providerType: 'Google',
      providerDetails: { authorize_scopes: 'profile email openid phone' },
      loaded: {
        providerDetails: changed.providerDetails,
        attributeMapping: changed.attributeMapping,
      },
    });
  });

  it('should ask at once for the secret of an own client ID after a change elsewhere', async () => {
    // Arrange: another tool left the secret out, so the first save needs none
    const user = userEvent.setup();
    const url = providersApiUrls.identityProvider('Google');
    const provider = createGoogleProvider({ storedSecrets: [] });
    const changed = createGoogleProvider({
      providerDetails: { ...provider.providerDetails, client_id: 'gid-elsewhere' },
    });
    const fetchMock = mockForm(
      changedElsewhere({
        read: url,
        save: `PUT ${url}`,
        before: { identityProvider: provider },
        after: { identityProvider: changed },
        saved: { body: { identityProvider: changed } },
      }),
    );
    renderApp(providersPages.editProvider('Google'));
    await user.type(await screen.findByLabelText('Client ID'), '-mine');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(/is not the stored one, so enter its client secret first/),
    ).toBeVisible();
    expect(
      screen.getByText('Enter the client secret that belongs to this client ID.'),
    ).toBeVisible();
    await user.type(screen.getByLabelText('Client secret'), 'my-secret');
    expect(screen.getByText(/Save again to replace its settings/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Identity provider Google updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', url)[1]).toMatchObject({
      providerDetails: { client_id: 'gid-mine', client_secret: 'my-secret' },
    });
  });

  it('should send nothing when the user changed nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockForm({
      [providersApiUrls.identityProvider('Google')]: {
        body: { identityProvider: createGoogleProvider() },
      },
    });
    renderApp(providersPages.editProvider('Google'));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByRole('heading', { name: 'Google', level: 1 });
    expect(getRequestBodies(fetchMock, 'PUT', providersApiUrls.identityProvider('Google'))).toEqual(
      [],
    );
  });

  it('should show a refused save above the buttons', async () => {
    // Arrange
    const user = userEvent.setup();
    mockForm({
      [providersApiUrls.identityProvider('Google')]: {
        body: { identityProvider: createGoogleProvider() },
      },
      [`PUT ${providersApiUrls.identityProvider('Google')}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'The client ID is not valid.'),
      },
    });
    renderApp(providersPages.editProvider('Google'));
    await user.type(await screen.findByLabelText('Client ID'), '-2');
    await user.type(screen.getByLabelText('Client secret'), 'secret-2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('The client ID is not valid.');
    expect(screen.getByLabelText('Client ID')).toHaveValue('gid-2');
  });

  it('should explain a failed issuer lookup under the issuer URL', async () => {
    // Arrange
    const user = userEvent.setup();
    mockForm({
      [providersApiUrls.identityProvider('lc-oidc')]: {
        body: { identityProvider: createOidcProvider() },
      },
      [`PUT ${providersApiUrls.identityProvider('lc-oidc')}`]: {
        status: 400,
        body: errorBody('InvalidParameterException', 'issuer.example.com'),
      },
    });
    renderApp(providersPages.editProvider('lc-oidc'));
    const clientId = await screen.findByLabelText('Client ID');
    await user.clear(clientId);
    await user.type(clientId, 'oid2');
    await user.type(screen.getByLabelText('Client secret'), 'secret-2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(
        "The emulator could not reach issuer.example.com to look up the provider's endpoints. Choose Manual input and enter them.",
      ),
    ).toBeVisible();
  });

  it('should say the provider does not exist when it answers 404', async () => {
    // Arrange
    mockForm({
      [providersApiUrls.identityProvider('Nope')]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'Identity provider Nope does not exist.'),
      },
    });

    // Act
    renderApp(providersPages.editProvider('Nope'));

    // Assert
    expect(await screen.findByText('Identity provider not found')).toBeInTheDocument();
  });
});
