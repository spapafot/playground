import { cognitoApiUrls, TEST_POOL_ID } from '../cognito-test-data';
import type { IdentityProviderDetail, IdentityProviderSummary } from './providers-types';

const CREATED_AT = '2026-11-20T10:00:00.000Z';
const UPDATED_AT = '2026-11-20T11:00:00.000Z';
export const TEST_FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-cog-prov-fn';
export const OTHER_FUNCTION_ARN =
  'arn:aws:lambda:us-east-1:000000000000:function:lc-cog-prov-other';
export const SAML_METADATA =
  '<md:EntityDescriptor entityID="https://idp.example.com"></md:EntityDescriptor>';

const POOL_PAGE = `/cognito/user-pools/${TEST_POOL_ID}`;

/** Pages of the providers area. */
export const providersPages = {
  providers: `${POOL_PAGE}/authentication/social-and-custom-providers`,
  addProvider: `${POOL_PAGE}/authentication/social-and-custom-providers/add`,
  provider: (providerName: string) =>
    `${POOL_PAGE}/authentication/social-and-custom-providers/details/${encodeURIComponent(providerName)}`,
  editProvider: (providerName: string) =>
    `${POOL_PAGE}/authentication/social-and-custom-providers/details/${encodeURIComponent(providerName)}/edit`,
  extensions: `${POOL_PAGE}/authentication/extensions`,
  addTrigger: `${POOL_PAGE}/authentication/extensions/lambda/create`,
  editTrigger: (trigger: string) => `${POOL_PAGE}/authentication/extensions/lambda/${trigger}/edit`,
};

/** URLs the web calls, with the /api prefix the fetch stub sees. */
export const providersApiUrls = {
  identityProviders: `${cognitoApiUrls.userPool()}/identity-providers`,
  identityProvider: (providerName: string) =>
    `${cognitoApiUrls.userPool()}/identity-providers/${encodeURIComponent(providerName)}`,
  signingCertificate: `${cognitoApiUrls.userPool()}/signing-certificate`,
  lambdaTrigger: (trigger: string) => `${cognitoApiUrls.userPool()}/lambda-triggers/${trigger}`,
  lambdaFunctions: '/api/lambda/functions',
};

export function createProviderSummary(
  overrides: Partial<IdentityProviderSummary> = {},
): IdentityProviderSummary {
  return {
    providerName: 'Google',
    providerType: 'Google',
    creationDate: CREATED_AT,
    lastModifiedDate: UPDATED_AT,
    ...overrides,
  };
}

/** Google as the emulator stores it: the filled-in endpoints and the default username mapping. */
export function createGoogleProvider(
  overrides: Partial<IdentityProviderDetail> = {},
): IdentityProviderDetail {
  return {
    ...createProviderSummary(),
    providerDetails: {
      client_id: 'gid',
      authorize_scopes: 'profile email openid',
      authorize_url: 'https://accounts.google.com/o/oauth2/v2/auth',
      token_url: 'https://www.googleapis.com/oauth2/v4/token',
    },
    storedSecrets: ['client_secret'],
    attributeMapping: { username: 'sub', email: 'email' },
    idpIdentifiers: [],
    ...overrides,
  };
}

export function createOidcProvider(
  overrides: Partial<IdentityProviderDetail> = {},
): IdentityProviderDetail {
  return {
    ...createProviderSummary({ providerName: 'lc-oidc', providerType: 'OIDC' }),
    providerDetails: {
      client_id: 'oid',
      authorize_scopes: 'openid',
      attributes_request_method: 'GET',
      oidc_issuer: 'https://issuer.example.com',
      attributes_url_add_attributes: 'false',
    },
    storedSecrets: ['client_secret'],
    attributeMapping: { username: 'sub' },
    idpIdentifiers: ['example.com'],
    ...overrides,
  };
}

export function createSamlProvider(
  overrides: Partial<IdentityProviderDetail> = {},
): IdentityProviderDetail {
  return {
    ...createProviderSummary({ providerName: 'lc-saml', providerType: 'SAML' }),
    providerDetails: { MetadataFile: SAML_METADATA },
    storedSecrets: [],
    attributeMapping: { email: 'emailaddress' },
    idpIdentifiers: [],
    ...overrides,
  };
}

export function createLambdaFunctions() {
  return [
    { functionName: 'lc-cog-prov-fn', functionArn: TEST_FUNCTION_ARN },
    { functionName: 'lc-cog-prov-other', functionArn: OTHER_FUNCTION_ARN },
  ];
}
