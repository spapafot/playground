import { describe, expect, it } from 'vitest';

import { replacedValues } from '../../../../utils/edited-form';
import { createOAuthClient } from '../identity-memory-test-data';
import {
  describeOAuthClient,
  EMPTY_OAUTH_CLIENT_FORM,
  formValuesFromClient,
  hasOAuthClientFormErrors,
  reapplyOAuthClientEdits,
  toCreateOAuthClientInput,
  toUpdateOAuthClientInput,
  validateOAuthClientForm,
  vendorOptions,
} from './oauth-client-form';

const FILLED = {
  ...EMPTY_OAUTH_CLIENT_FORM,
  name: 'lc-client',
  clientId: 'id',
  clientSecret: 'secret',
};

describe('oauth-client-form', () => {
  it('should require a discovery URL for a custom provider', () => {
    // Act
    const errors = validateOAuthClientForm({ ...FILLED, vendor: 'CustomOauth2' });

    // Assert
    expect(errors.discoveryUrl).toBe('Enter the discovery URL.');
    expect(hasOAuthClientFormErrors(errors)).toBe(true);
  });

  it('should refuse a discovery URL without a scheme', () => {
    // Act
    const errors = validateOAuthClientForm({
      ...FILLED,
      vendor: 'CustomOauth2',
      discoveryUrl: 'idp.example.com',
    });

    // Assert
    expect(errors.discoveryUrl).toBe('Enter a URL that starts with https:// or http://.');
  });

  it('should send the tenant of a Microsoft client only when one is given', () => {
    // Act
    const withTenant = toCreateOAuthClientInput({
      ...FILLED,
      vendor: 'MicrosoftOauth2',
      tenantId: ' tenant-1 ',
    });
    const withoutTenant = toCreateOAuthClientInput({ ...FILLED, vendor: 'MicrosoftOauth2' });

    // Assert
    expect(withTenant.tenantId).toBe('tenant-1');
    expect(withoutTenant).not.toHaveProperty('tenantId');
  });

  it('should not send a discovery for a built-in vendor', () => {
    // Act
    const input = toCreateOAuthClientInput({ ...FILLED, discoveryUrl: 'https://left.over/x' });

    // Assert
    expect(input).toEqual({
      name: 'lc-client',
      vendor: 'GoogleOauth2',
      clientId: 'id',
      clientSecret: 'secret',
    });
  });

  it('should read the tenant back from a Microsoft discovery URL', () => {
    // Act
    const values = formValuesFromClient(
      createOAuthClient({
        vendor: 'MicrosoftOauth2',
        discoveryUrl:
          'https://login.microsoftonline.com/tenant-1/v2.0/.well-known/openid-configuration',
      }),
    );

    // Assert
    expect(values).toMatchObject({
      vendor: 'MicrosoftOauth2',
      tenantId: 'tenant-1',
      clientSecret: '',
    });
  });

  it('should start a custom client with its manual configuration', () => {
    // Act
    const values = formValuesFromClient(
      createOAuthClient({
        vendor: 'CustomOauth2',
        discoveryUrl: null,
        authorizationServerMetadata: {
          issuer: 'https://idp.example.com',
          authorizationEndpoint: 'https://idp.example.com/authorize',
          tokenEndpoint: 'https://idp.example.com/token',
          responseTypes: ['code'],
        },
      }),
    );

    // Assert
    expect(values).toMatchObject({
      discoveryType: 'metadata',
      issuer: 'https://idp.example.com',
      tokenEndpoint: 'https://idp.example.com/token',
    });
  });

  it('should ask for the secret again only when the client does not keep it', () => {
    // Arrange
    const managed = createOAuthClient();
    const external = createOAuthClient({
      clientSecretSource: 'EXTERNAL',
      needsClientSecret: false,
    });
    const values = { ...formValuesFromClient(external), clientId: 'other' };

    // Act and assert
    expect(validateOAuthClientForm(values, managed).clientSecret).toBe('Enter the client secret.');
    expect(validateOAuthClientForm(values, external).clientSecret).toBeUndefined();
    expect(
      validateOAuthClientForm({ ...values, vendor: 'SlackOauth2' }, external).clientSecret,
    ).toBe('Enter the client secret.');
  });

  it('should keep a vendor that the form does not offer', () => {
    // Arrange
    const client = createOAuthClient({ vendor: 'OktaOauth2' });

    // Act
    const input = toUpdateOAuthClientInput(client, {
      ...formValuesFromClient(client),
      clientSecret: 'secret',
    });

    // Assert
    expect(vendorOptions(client.vendor).at(-1)).toEqual({ value: 'OktaOauth2', label: 'Okta' });
    expect(input).toEqual({
      vendor: 'OktaOauth2',
      clientId: 'lc-client-id',
      clientSecret: 'secret',
      loaded: { updatedAt: client.updatedAt },
    });
  });

  it('should keep the client of the user when it was given another provider elsewhere', () => {
    // Arrange
    const opened = createOAuthClient();
    const edited = { ...formValuesFromClient(opened), clientId: 'mine', clientSecret: 'secret' };
    const stored = createOAuthClient({ vendor: 'SlackOauth2', clientId: 'theirs' });

    // Act
    const openedValues = formValuesFromClient(opened);
    const storedValues = formValuesFromClient(stored);
    const values = reapplyOAuthClientEdits(openedValues, edited, storedValues);

    // Assert
    expect(values).toEqual(edited);
    expect(
      replacedValues(
        describeOAuthClient(openedValues),
        describeOAuthClient(storedValues),
        describeOAuthClient(values),
      ),
    ).toEqual([
      { label: 'Provider', text: 'Slack' },
      { label: 'Client ID', text: 'theirs' },
    ]);
  });
});
