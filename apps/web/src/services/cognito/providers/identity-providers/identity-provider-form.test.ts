import { describe, expect, it } from 'vitest';

import {
  createGoogleProvider,
  createOidcProvider,
  createSamlProvider,
} from '../providers-test-data';
import type { IdentityProviderDetail, ProviderType } from '../providers-types';
import {
  fromIdentityProvider,
  hasProviderFormErrors,
  initialFormState,
  type ProviderFormState,
  replacedClient,
  toProviderChanges,
  toProviderInput,
  validateProviderChanges,
  validateProviderForm,
} from './identity-provider-form';
import { toDetailItems } from './provider-options';

describe('fromIdentityProvider', () => {
  it('should read the stored settings and keep the username mapping apart', () => {
    // Act
    const state = fromIdentityProvider(createGoogleProvider(), 'Google');

    // Assert
    expect(state).toMatchObject({
      clientId: 'gid',
      clientSecret: '',
      hasStoredSecret: true,
      authorizeScopes: 'profile email openid',
      mappings: [{ userPoolAttribute: 'email', providerAttribute: 'email' }],
      usernameMapping: 'sub',
    });
  });

  it('should choose manual input for an OIDC provider with stored endpoints', () => {
    // Arrange
    const provider = createOidcProvider();
    provider.providerDetails.authorize_url = 'https://issuer.example.com/authorize';

    // Act
    const state = fromIdentityProvider(provider, 'OIDC');

    // Assert
    expect(state.setupMethod).toBe('manual');
    expect(state.authorizeUrl).toBe('https://issuer.example.com/authorize');
  });
});

describe('validateProviderForm', () => {
  it.each([
    ['ab', 'Use 3-32 characters without spaces or underscores.'],
    ['my_idp', 'Use 3-32 characters without spaces or underscores.'],
    ['x'.repeat(33), 'Use 3-32 characters without spaces or underscores.'],
    ['', 'Enter a provider name.'],
  ])('should refuse the provider name "%s"', (providerName, message) => {
    // Act
    const errors = validateProviderForm({ ...initialFormState('SAML'), providerName });

    // Assert
    expect(errors.providerName).toBe(message);
  });

  it('should accept a name with a slash and non-Latin letters', () => {
    // Act
    const errors = validateProviderForm({
      ...initialFormState('SAML'),
      providerName: 'corp/ünï',
      metadataFile: '<xml/>',
    });

    // Assert
    expect(hasProviderFormErrors(errors)).toBe(false);
  });

  it('should refuse duplicate identifiers and a mapping without an attribute', () => {
    // Act
    const errors = validateProviderForm({
      ...initialFormState('OIDC'),
      identifiers: ['example.com', 'example.com'],
      mappings: [{ userPoolAttribute: '', providerAttribute: 'mail' }],
    });

    // Assert
    expect(errors.identifiers).toEqual([undefined, 'Each identifier can be added once.']);
    expect(errors.mappings).toEqual([{ userPoolAttribute: 'Choose a user pool attribute.' }]);
  });
});

describe('toProviderInput', () => {
  it('should name a social provider after its type and trim the values', () => {
    // Act
    const input = toProviderInput({
      ...initialFormState('LoginWithAmazon'),
      providerName: 'ignored',
      clientId: ' aid ',
      clientSecret: 'secret',
    });

    // Assert
    expect(input).toEqual({
      providerType: 'LoginWithAmazon',
      providerName: 'LoginWithAmazon',
      providerDetails: { client_id: 'aid', client_secret: 'secret', authorize_scopes: 'profile' },
      attributeMapping: {},
      idpIdentifiers: [],
    });
  });

  it('should send only the issuer for an OIDC provider set up through its issuer URL', () => {
    // Act
    const input = toProviderInput({
      ...initialFormState('OIDC'),
      clientId: 'oid',
      clientSecret: 'secret',
      issuerUrl: 'https://issuer.example.com',
      authorizeUrl: 'https://left.over.example.com',
    });

    // Assert
    expect(input.providerDetails).toEqual({
      client_id: 'oid',
      client_secret: 'secret',
      authorize_scopes: 'openid',
      attributes_request_method: 'GET',
      oidc_issuer: 'https://issuer.example.com',
    });
  });
});

describe('toProviderChanges', () => {
  /** The changes of a form that nobody else changed meanwhile. */
  function changesOf(provider: IdentityProviderDetail, edits: Partial<ProviderFormState>) {
    const opened = fromIdentityProvider(provider, provider.providerType as ProviderType);
    return toProviderChanges(opened, { ...opened, ...edits }, provider);
  }

  it('should give nothing for the state that the form was opened with', () => {
    expect(changesOf(createGoogleProvider(), {})).toBeUndefined();
  });

  it('should give the changed detail with the details and the mapping it belongs to', () => {
    // Arrange
    const provider = createGoogleProvider();

    // Act
    const changes = changesOf(provider, { clientSecret: 'new-secret' });

    // Assert
    expect(changes).toEqual({
      providerType: 'Google',
      providerDetails: { client_secret: 'new-secret' },
      loaded: {
        providerDetails: provider.providerDetails,
        attributeMapping: provider.attributeMapping,
      },
    });
  });

  it('should give everything that the form shows after a change elsewhere', () => {
    // Arrange
    const provider = createGoogleProvider();
    const opened = fromIdentityProvider(provider, 'Google');
    const current = createGoogleProvider({
      providerDetails: { ...provider.providerDetails, client_id: 'gid-elsewhere' },
      attributeMapping: { username: 'sub', nickname: 'name' },
    });

    // Act
    const changes = toProviderChanges(
      opened,
      { ...opened, authorizeScopes: 'openid', clientSecret: 'gsecret' },
      current,
    );

    // Assert
    expect(changes).toEqual({
      providerType: 'Google',
      providerDetails: { client_id: 'gid', client_secret: 'gsecret', authorize_scopes: 'openid' },
      attributeMapping: { email: 'email' },
      loaded: {
        providerDetails: current.providerDetails,
        attributeMapping: current.attributeMapping,
      },
    });
  });

  it('should remove the endpoints of an OIDC provider that goes back to its issuer URL', () => {
    // Arrange
    const provider = createOidcProvider();
    Object.assign(provider.providerDetails, {
      authorize_url: 'https://issuer.example.com/a',
      token_url: 'https://issuer.example.com/t',
      attributes_url: 'https://issuer.example.com/u',
      jwks_uri: 'https://issuer.example.com/j',
    });

    // Act
    const changes = changesOf(provider, { setupMethod: 'issuer' });

    // Assert
    expect(changes?.providerDetails).toEqual({
      authorize_url: null,
      token_url: null,
      attributes_url: null,
      jwks_uri: null,
    });
  });

  it('should give only the new metadata source of a SAML provider', () => {
    // Arrange
    const provider = createSamlProvider({
      providerDetails: { MetadataURL: 'https://idp.example.com/metadata' },
    });

    // Act
    const changes = changesOf(provider, { metadataSource: 'file', metadataFile: '<xml/>' });

    // Assert
    expect(changes?.providerDetails).toEqual({ MetadataFile: '<xml/>' });
  });

  it('should send changed identifiers with only the opened ones to compare with', () => {
    // Arrange
    const provider = createSamlProvider({ idpIdentifiers: ['example.com'] });

    // Act
    const changes = changesOf(provider, { identifiers: ['example.com', 'example.org'] });

    // Assert
    expect(changes).toEqual({
      providerType: 'SAML',
      idpIdentifiers: ['example.com', 'example.org'],
      loaded: { idpIdentifiers: ['example.com'] },
    });
  });
});

describe('validateProviderChanges', () => {
  it('should pass stored settings that the form would refuse as new ones', () => {
    // Another tool can leave the secret out, and AWS can look up some of the endpoints itself
    const opened: ProviderFormState = {
      ...initialFormState('OIDC'),
      clientId: 'client',
      issuerUrl: 'https://issuer.example.com',
      setupMethod: 'manual',
      tokenUrl: 'https://issuer.example.com/token',
      identifiers: ['corp/example'],
    };

    const errors = validateProviderChanges(opened, { ...opened, authorizeScopes: 'openid email' });

    expect(hasProviderFormErrors(errors)).toBe(false);
  });

  it('should ask for the endpoints once the user chooses manual input', () => {
    const opened: ProviderFormState = {
      ...initialFormState('OIDC'),
      clientId: 'client',
      clientSecret: 'secret',
      issuerUrl: 'https://issuer.example.com',
    };

    const errors = validateProviderChanges(opened, { ...opened, setupMethod: 'manual' });

    expect(errors.tokenUrl).toBe('Enter the token endpoint.');
  });
});

describe('the stored secret in validateProviderChanges', () => {
  const google = fromIdentityProvider(createGoogleProvider(), 'Google');
  const apple: ProviderFormState = {
    ...initialFormState('SignInWithApple'),
    clientId: 'com.example',
    teamId: 'TEAM',
    keyId: 'KEY',
    hasStoredSecret: true,
  };

  it('should let an empty secret keep the stored one', () => {
    const errors = validateProviderChanges(google, { ...google, authorizeScopes: 'openid' });

    expect(hasProviderFormErrors(errors)).toBe(false);
  });

  it('should ask for the secret of another client ID', () => {
    const errors = validateProviderChanges(google, { ...google, clientId: 'gid2' });

    expect(errors.clientSecret).toBe('Enter the client secret that belongs to this client ID.');
  });

  it('should ask for the secret when the client ID changed elsewhere', () => {
    const errors = validateProviderChanges(google, google, { ...google, clientId: 'elsewhere' });

    expect(errors.clientSecret).toBe('Enter the client secret that belongs to this client ID.');
  });

  it('should ask for the private key of another Apple key, but not of another Services ID', () => {
    const otherKey = validateProviderChanges(apple, { ...apple, keyId: 'KEY2' });
    const otherService = validateProviderChanges(apple, { ...apple, clientId: 'com.other' });

    expect(otherKey.privateKey).toBe(
      'Enter the private key that belongs to this team ID and key ID.',
    );
    expect(otherService.privateKey).toBeUndefined();
  });
});

describe('replacedClient', () => {
  const google = fromIdentityProvider(createGoogleProvider(), 'Google');
  const newGoogle = { ...google, clientId: 'elsewhere' };

  it('should give the new client ID when the user changed neither the ID nor the secret', () => {
    const shown = { ...google, authorizeScopes: 'openid' };

    expect(replacedClient(google, shown, newGoogle)).toEqual({ clientId: 'elsewhere' });
  });

  it.each([
    ['typed another client ID', { clientId: 'mine' }],
    ['typed the secret of the client ID', { clientSecret: 'secret' }],
  ])('should keep the client of a user who %s', (_case, typed) => {
    expect(replacedClient(google, { ...google, ...typed }, newGoogle)).toBeUndefined();
  });

  it('should give nothing when the client is the same', () => {
    const stored = { ...google, authorizeScopes: 'email' };

    expect(replacedClient(google, google, stored)).toBeUndefined();
  });

  it('should give the issuer and the endpoints with the client ID of an OIDC provider', () => {
    const opened = fromIdentityProvider(createOidcProvider(), 'OIDC');
    const client = {
      clientId: 'elsewhere',
      setupMethod: 'manual' as const,
      issuerUrl: 'https://other.example.com',
      authorizeUrl: 'https://other.example.com/a',
      tokenUrl: 'https://other.example.com/t',
      attributesUrl: 'https://other.example.com/u',
      jwksUri: 'https://other.example.com/j',
    };

    expect(replacedClient(opened, opened, { ...opened, ...client })).toEqual(client);
  });

  it('should give the three IDs of Sign in with Apple when its key was replaced', () => {
    const opened: ProviderFormState = {
      ...initialFormState('SignInWithApple'),
      clientId: 'com.example',
      teamId: 'TEAM',
      keyId: 'KEY',
      hasStoredSecret: true,
    };

    expect(replacedClient(opened, opened, { ...opened, keyId: 'KEY2' })).toEqual({
      clientId: 'com.example',
      teamId: 'TEAM',
      keyId: 'KEY2',
    });
  });
});

describe('toDetailItems', () => {
  it('should mask secrets, call the Apple client ID its Services ID and skip the metadata', () => {
    // Act
    const items = toDetailItems({
      providerType: 'SignInWithApple',
      providerDetails: { client_id: 'com.example', MetadataFile: '<xml/>', custom_key: 'value' },
      storedSecrets: ['private_key'],
    });

    // Assert
    expect(items).toEqual([
      { key: 'client_id', label: 'Services ID', value: 'com.example' },
      { key: 'private_key', label: 'Private key', value: '********' },
      { key: 'custom_key', label: 'custom_key', value: 'value' },
    ]);
  });
});
