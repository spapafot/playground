import { describe, expect, it } from 'vitest';

import { createGoogleProvider, createOidcProvider } from '../providers-test-data';
import {
  fromIdentityProvider,
  hasProviderFormErrors,
  initialFormState,
  type ProviderFormState,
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
      clientSecret: 'gsecret',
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
  it('should give nothing for the state that the form was opened with', () => {
    // Arrange
    const opened = fromIdentityProvider(createGoogleProvider(), 'Google');

    // Act
    const changes = toProviderChanges(opened, { ...opened });

    // Assert
    expect(changes).toBeUndefined();
  });

  it('should give only the changed detail and never a secret to compare with', () => {
    // Arrange
    const opened = fromIdentityProvider(createGoogleProvider(), 'Google');

    // Act
    const changes = toProviderChanges(opened, { ...opened, clientSecret: 'new-secret' });

    // Assert
    expect(changes).toEqual({
      providerType: 'Google',
      providerDetails: { client_secret: 'new-secret' },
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
    const opened = fromIdentityProvider(provider, 'OIDC');

    // Act
    const changes = toProviderChanges(opened, { ...opened, setupMethod: 'issuer' });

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
    const opened: ProviderFormState = {
      ...initialFormState('SAML'),
      metadataSource: 'url',
      metadataUrl: 'https://idp.example.com/metadata',
    };

    // Act
    const changes = toProviderChanges(opened, {
      ...opened,
      metadataSource: 'file',
      metadataFile: '<xml/>',
    });

    // Assert
    expect(changes).toEqual({
      providerType: 'SAML',
      providerDetails: { MetadataFile: '<xml/>' },
    });
  });

  it('should send changed identifiers with those that the form was opened with', () => {
    // Arrange
    const opened = { ...initialFormState('SAML'), identifiers: ['example.com'] };

    // Act
    const changes = toProviderChanges(opened, {
      ...opened,
      identifiers: ['example.com', 'example.org'],
    });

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

describe('toDetailItems', () => {
  it('should mask secrets, call the Apple client ID its Services ID and skip the metadata', () => {
    // Act
    const items = toDetailItems('SignInWithApple', {
      private_key: 'key',
      client_id: 'com.example',
      MetadataFile: '<xml/>',
      custom_key: 'value',
    });

    // Assert
    expect(items).toEqual([
      { key: 'client_id', label: 'Services ID', value: 'com.example' },
      { key: 'private_key', label: 'Private key', value: '********' },
      { key: 'custom_key', label: 'custom_key', value: 'value' },
    ]);
  });
});
