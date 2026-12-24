import {
  CognitoIdentityProviderClient,
  DescribeIdentityProviderCommand,
  type IdentityProviderType,
  ListIdentityProvidersCommand,
  UpdateIdentityProviderCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  listIdentityProviders,
  mergeAttributeMapping,
  mergeProviderDetails,
  toIdentityProviderDetail,
  toPemCertificate,
  updateIdentityProvider,
} from './identity-providers-service.js';

const POOL_ID = 'us-east-1_abc123';
const CREATED = new Date('2026-11-20T10:00:00.000Z');
const UPDATED = new Date('2026-11-20T11:00:00.000Z');

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

function createGoogleProvider(overrides: Partial<IdentityProviderType> = {}): IdentityProviderType {
  return {
    UserPoolId: POOL_ID,
    ProviderName: 'Google',
    ProviderType: 'Google',
    ProviderDetails: {
      client_id: 'gid',
      client_secret: 'gsecret',
      authorize_scopes: 'profile email openid',
      authorize_url: 'https://accounts.google.com/o/oauth2/v2/auth',
      token_url: 'https://www.googleapis.com/oauth2/v4/token',
    },
    AttributeMapping: { username: 'sub', email: 'email' },
    IdpIdentifiers: [],
    CreationDate: CREATED,
    LastModifiedDate: UPDATED,
    ...overrides,
  };
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('toIdentityProviderDetail', () => {
  it('should map the provider with ISO dates and its details as stored', () => {
    // Act
    const detail = toIdentityProviderDetail(createGoogleProvider());

    // Assert
    expect(detail).toEqual({
      providerName: 'Google',
      providerType: 'Google',
      creationDate: '2026-11-20T10:00:00.000Z',
      lastModifiedDate: '2026-11-20T11:00:00.000Z',
      providerDetails: expect.objectContaining({ client_secret: 'gsecret' }) as unknown,
      attributeMapping: { username: 'sub', email: 'email' },
      idpIdentifiers: [],
    });
  });

  it('should fill in empty values for a provider without details, mapping or dates', () => {
    // Act
    const detail = toIdentityProviderDetail({ ProviderName: 'lc-saml', ProviderType: 'SAML' });

    // Assert
    expect(detail).toMatchObject({
      providerDetails: {},
      attributeMapping: {},
      idpIdentifiers: [],
      creationDate: null,
      lastModifiedDate: null,
    });
  });
});

describe('mergeProviderDetails', () => {
  it('should keep the endpoints Cognito filled in for a social provider', () => {
    // Act
    const merged = mergeProviderDetails(
      { client_id: 'old', client_secret: 'old', authorize_url: 'https://accounts.google.com/a' },
      { client_id: 'new', client_secret: 'secret', authorize_scopes: 'openid' },
    );

    // Assert
    expect(merged).toEqual({
      authorize_url: 'https://accounts.google.com/a',
      client_id: 'new',
      client_secret: 'secret',
      authorize_scopes: 'openid',
    });
  });

  it('should drop the manual OIDC endpoints that the form removes', () => {
    // Act
    const merged = mergeProviderDetails(
      {
        client_id: 'oid',
        oidc_issuer: 'https://issuer.example.com',
        authorize_url: 'https://issuer.example.com/authorize',
        jwks_uri: 'https://issuer.example.com/jwks',
        attributes_url_add_attributes: 'false',
      },
      { authorize_url: null, jwks_uri: null },
    );

    // Assert
    expect(merged).toEqual({
      attributes_url_add_attributes: 'false',
      client_id: 'oid',
      oidc_issuer: 'https://issuer.example.com',
    });
  });

  it('should replace a SAML metadata file with a metadata URL and keep the other options', () => {
    // Act
    const merged = mergeProviderDetails(
      { MetadataFile: '<xml/>', IDPSignout: 'true' },
      { MetadataURL: 'https://idp.example.com/metadata' },
    );

    // Assert
    expect(merged).toEqual({ IDPSignout: 'true', MetadataURL: 'https://idp.example.com/metadata' });
  });
});

describe('mergeAttributeMapping', () => {
  it('should keep the stored username mapping when the change leaves it out', () => {
    // Act
    const merged = mergeAttributeMapping({ username: 'email', name: 'name' }, { email: 'email' });

    // Assert
    expect(merged).toEqual({ username: 'email', email: 'email' });
  });

  it('should send the change as it is when the provider has no username mapping', () => {
    // Act
    const merged = mergeAttributeMapping({ email: 'mail' }, { name: 'displayName' });

    // Assert
    expect(merged).toEqual({ name: 'displayName' });
  });

  it('should change only what the user changed since the form was opened', () => {
    // Act
    const merged = mergeAttributeMapping(
      { username: 'sub', email: 'mail2', nickname: 'nick', name: 'name' },
      { email: 'mail', name: 'displayName', gender: 'gender' },
      { username: 'sub', email: 'mail', name: 'name', locale: 'locale' },
    );

    // Assert
    expect(merged).toEqual({
      username: 'sub',
      email: 'mail2',
      nickname: 'nick',
      name: 'displayName',
      gender: 'gender',
    });
  });
});

describe('toPemCertificate', () => {
  it('should wrap the base64 certificate in PEM lines of 64 characters', () => {
    // Arrange
    const base64 = 'A'.repeat(100);

    // Act
    const pem = toPemCertificate(base64);

    // Assert
    expect(pem).toBe(
      `-----BEGIN CERTIFICATE-----\n${'A'.repeat(64)}\n${'A'.repeat(36)}\n-----END CERTIFICATE-----\n`,
    );
  });

  it('should leave a certificate that is already PEM unchanged', () => {
    // Arrange
    const pem = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n';

    // Act and Assert
    expect(toPemCertificate(pem)).toBe(pem);
  });
});

describe('listIdentityProviders', () => {
  it('should read every page of providers', async () => {
    // Arrange
    cognitoMock
      .on(ListIdentityProvidersCommand, { UserPoolId: POOL_ID, MaxResults: 60 })
      .resolves({
        Providers: [{ ProviderName: 'Google', ProviderType: 'Google', CreationDate: CREATED }],
        NextToken: 'next',
      })
      .on(ListIdentityProvidersCommand, { UserPoolId: POOL_ID, MaxResults: 60, NextToken: 'next' })
      .resolves({ Providers: [{ ProviderName: 'lc-saml', ProviderType: 'SAML' }] });

    // Act
    const providers = await listIdentityProviders(client, POOL_ID);

    // Assert
    expect(providers.map((provider) => provider.providerName)).toEqual(['Google', 'lc-saml']);
    expect(providers[0]?.creationDate).toBe('2026-11-20T10:00:00.000Z');
  });
});

describe('updateIdentityProvider', () => {
  it('should send the form details with the stored endpoints and the username mapping', async () => {
    // Arrange
    cognitoMock
      .on(DescribeIdentityProviderCommand)
      .resolves({ IdentityProvider: createGoogleProvider() });
    cognitoMock
      .on(UpdateIdentityProviderCommand)
      .resolves({ IdentityProvider: createGoogleProvider() });

    // Act
    await updateIdentityProvider(client, POOL_ID, 'Google', {
      providerType: 'Google',
      providerDetails: { client_id: 'gid2', client_secret: 's2', authorize_scopes: 'openid' },
      attributeMapping: { name: 'name' },
      idpIdentifiers: [],
    });

    // Assert
    expect(cognitoMock.commandCalls(UpdateIdentityProviderCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      ProviderName: 'Google',
      ProviderDetails: {
        client_id: 'gid2',
        client_secret: 's2',
        authorize_scopes: 'openid',
        authorize_url: 'https://accounts.google.com/o/oauth2/v2/auth',
        token_url: 'https://www.googleapis.com/oauth2/v4/token',
      },
      AttributeMapping: { username: 'sub', name: 'name' },
      IdpIdentifiers: [],
    });
  });

  it('should leave out details that did not change, so OIDC discovery is not run', async () => {
    // Arrange
    const details = {
      client_id: 'oid',
      client_secret: 'osecret',
      authorize_scopes: 'openid',
      attributes_request_method: 'GET',
      oidc_issuer: 'https://issuer.example.com',
    };
    cognitoMock.on(DescribeIdentityProviderCommand).resolves({
      IdentityProvider: {
        ProviderName: 'lc-oidc',
        ProviderType: 'OIDC',
        ProviderDetails: { ...details, attributes_url_add_attributes: 'false' },
        AttributeMapping: { username: 'sub' },
      },
    });
    cognitoMock
      .on(UpdateIdentityProviderCommand)
      .resolves({ IdentityProvider: { ProviderName: 'lc-oidc' } });

    // Act
    await updateIdentityProvider(client, POOL_ID, 'lc-oidc', {
      providerType: 'OIDC',
      providerDetails: details,
      attributeMapping: { email: 'email' },
      idpIdentifiers: ['example.com'],
    });

    // Assert
    expect(cognitoMock.commandCalls(UpdateIdentityProviderCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      ProviderName: 'lc-oidc',
      AttributeMapping: { username: 'sub', email: 'email' },
      IdpIdentifiers: ['example.com'],
    });
  });

  it('should keep the identifiers and the mapping that were changed elsewhere', async () => {
    // Arrange
    cognitoMock.on(DescribeIdentityProviderCommand).resolves({
      IdentityProvider: createGoogleProvider({
        AttributeMapping: { username: 'sub', email: 'email', nickname: 'nick' },
        IdpIdentifiers: ['one', 'elsewhere'],
      }),
    });
    cognitoMock
      .on(UpdateIdentityProviderCommand)
      .resolves({ IdentityProvider: createGoogleProvider() });

    // Act
    await updateIdentityProvider(client, POOL_ID, 'Google', {
      providerType: 'Google',
      providerDetails: { client_id: 'gid2' },
      attributeMapping: { email: 'email', name: 'name' },
      idpIdentifiers: ['two'],
      loaded: { attributeMapping: { email: 'email' }, idpIdentifiers: ['one'] },
    });

    // Assert
    expect(cognitoMock.commandCalls(UpdateIdentityProviderCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      ProviderName: 'Google',
      ProviderDetails: { ...createGoogleProvider().ProviderDetails, client_id: 'gid2' },
      AttributeMapping: { username: 'sub', email: 'email', nickname: 'nick', name: 'name' },
      IdpIdentifiers: ['elsewhere', 'two'],
    });
  });

  it('should send only the mapping when nothing else is in the request', async () => {
    // Arrange
    cognitoMock.on(DescribeIdentityProviderCommand).resolves({
      IdentityProvider: createGoogleProvider({ IdpIdentifiers: ['one'] }),
    });
    cognitoMock
      .on(UpdateIdentityProviderCommand)
      .resolves({ IdentityProvider: createGoogleProvider() });

    // Act
    await updateIdentityProvider(client, POOL_ID, 'Google', {
      providerType: 'Google',
      attributeMapping: { name: 'name' },
    });

    // Assert
    expect(cognitoMock.commandCalls(UpdateIdentityProviderCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      ProviderName: 'Google',
      AttributeMapping: { username: 'sub', name: 'name' },
    });
  });

  it('should refuse a change for another provider type without calling update', async () => {
    // Arrange
    cognitoMock
      .on(DescribeIdentityProviderCommand)
      .resolves({ IdentityProvider: createGoogleProvider() });

    // Act
    const update = updateIdentityProvider(client, POOL_ID, 'Google', {
      providerType: 'OIDC',
      providerDetails: {},
      attributeMapping: {},
      idpIdentifiers: [],
    });

    // Assert
    await expect(update).rejects.toMatchObject({
      name: 'VALIDATION_ERROR',
      $metadata: { httpStatusCode: 400 },
    });
    expect(cognitoMock.commandCalls(UpdateIdentityProviderCommand)).toHaveLength(0);
  });
});
