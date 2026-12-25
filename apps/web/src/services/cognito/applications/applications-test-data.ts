import { cognitoApiUrls, TEST_POOL_ID } from '../cognito-test-data';
import type {
  AppClientDetail,
  AppClientSummary,
  CustomDomain,
  ManagedLoginStyle,
  PoolDomain,
  ResourceServer,
  StyleAsset,
  StyleDetail,
  TermsDocument,
} from './applications-types';

const CREATED_AT = '2026-11-20T10:00:00.000Z';
export const TEST_CLIENT_ID = 'webclient123';
export const TEST_IDENTIFIER = 'https://api.example.com';
export const TEST_STYLE_ID = 'e81dfbbe-accf-436f-bd94-4d40ae724cca';
export const TEST_TERMS_ID = '1b9655a0-8617-4b13-9d5e-265548fc8835';

const poolUrl = cognitoApiUrls.userPool(TEST_POOL_ID);

/** URLs the web calls, with the /api prefix the fetch stub sees. */
export const applicationsApiUrls = {
  appClients: `${poolUrl}/app-clients`,
  appClient: (clientId: string = TEST_CLIENT_ID) => `${poolUrl}/app-clients/${clientId}`,
  shownSecret: (clientId: string = TEST_CLIENT_ID) =>
    `${poolUrl}/app-clients/${clientId}/client-secret`,
  clientSecrets: (clientId: string = TEST_CLIENT_ID) =>
    `${poolUrl}/app-clients/${clientId}/secrets`,
  clientSecret: (secretId: string, clientId: string = TEST_CLIENT_ID) =>
    `${poolUrl}/app-clients/${clientId}/secrets/${encodeURIComponent(secretId)}`,
  identityProviderOptions: `${poolUrl}/identity-provider-options`,
  resourceServers: `${poolUrl}/resource-servers`,
  resourceServer: (identifier: string = TEST_IDENTIFIER) =>
    `${poolUrl}/resource-servers/${encodeURIComponent(identifier)}`,
  domain: `${poolUrl}/domain`,
  customDomain: `${poolUrl}/custom-domain`,
  issuer: `${poolUrl}/issuer`,
  styles: `${poolUrl}/managed-login/styles`,
  style: (styleId: string = TEST_STYLE_ID) => `${poolUrl}/managed-login/styles/${styleId}`,
  terms: `${poolUrl}/managed-login/terms`,
  termsDocument: (termsId: string = TEST_TERMS_ID) => `${poolUrl}/managed-login/terms/${termsId}`,
  uiCustomization: `${poolUrl}/managed-login/ui-customization`,
  styleReset: `${poolUrl}/managed-login/styles/${TEST_STYLE_ID}/reset`,
  styleImage: (key: string) => `${poolUrl}/managed-login/styles/${TEST_STYLE_ID}/assets/${key}`,
  hostedUiLogo: `${poolUrl}/managed-login/ui-customization/logo`,
};

export function createAppClientSummary(
  overrides: Partial<AppClientSummary> = {},
): AppClientSummary {
  return { clientId: TEST_CLIENT_ID, clientName: 'lc-cog-apps-web', ...overrides };
}

/** A traditional web client as the create page makes it. */
export function createAppClientDetail(overrides: Partial<AppClientDetail> = {}): AppClientDetail {
  return {
    clientId: TEST_CLIENT_ID,
    clientName: 'lc-cog-apps-web',
    hasClientSecret: true,
    creationDate: CREATED_AT,
    lastModifiedDate: CREATED_AT,
    explicitAuthFlows: ['ALLOW_USER_AUTH', 'ALLOW_USER_SRP_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
    tokenValidity: {
      refreshToken: { value: 30, unit: 'days' },
      accessToken: { value: 60, unit: 'minutes' },
      idToken: { value: 60, unit: 'minutes' },
    },
    authSessionValidityMinutes: 3,
    enableTokenRevocation: true,
    preventUserExistenceErrors: true,
    callbackUrls: ['https://example.com/callback'],
    logoutUrls: [],
    supportedIdentityProviders: ['COGNITO'],
    allowedOAuthFlows: ['code'],
    allowedOAuthScopes: ['email', 'openid', 'phone'],
    readAttributes: null,
    writeAttributes: null,
    ...overrides,
  };
}

export function createResourceServer(overrides: Partial<ResourceServer> = {}): ResourceServer {
  return {
    identifier: TEST_IDENTIFIER,
    name: 'lc-cog-apps-api',
    scopes: [
      { scopeName: 'read', scopeDescription: 'Read' },
      { scopeName: 'write', scopeDescription: 'Write' },
    ],
    ...overrides,
  };
}

export const TEST_CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/one';

export function createCustomDomain(overrides: Partial<CustomDomain> = {}): CustomDomain {
  return {
    domain: 'auth.example.com',
    certificateArn: TEST_CERTIFICATE_ARN,
    managedLoginVersion: 2,
    status: 'ACTIVE',
    aliasTarget: 'd111111abcdef8.cloudfront.net',
    ...overrides,
  };
}

export function createPoolDomain(overrides: Partial<PoolDomain> = {}): PoolDomain {
  return { prefix: 'lc-cog-apps-domain', managedLoginVersion: 2, status: 'ACTIVE', ...overrides };
}

export function createStyle(overrides: Partial<ManagedLoginStyle> = {}): ManagedLoginStyle {
  return {
    managedLoginBrandingId: TEST_STYLE_ID,
    clientId: TEST_CLIENT_ID,
    clientName: 'lc-cog-apps-web',
    useCognitoProvidedValues: true,
    creationDate: CREATED_AT,
    lastModifiedDate: CREATED_AT,
    ...overrides,
  };
}

export function createTermsDocument(overrides: Partial<TermsDocument> = {}): TermsDocument {
  return {
    termsId: TEST_TERMS_ID,
    clientId: TEST_CLIENT_ID,
    clientName: 'lc-cog-apps-web',
    termsName: 'terms-of-use',
    termsSource: 'LINK',
    enforcement: 'NONE',
    links: { 'cognito:default': 'https://example.com/terms' },
    creationDate: CREATED_AT,
    lastModifiedDate: CREATED_AT,
    ...overrides,
  };
}

export function createStyleAsset(overrides: Partial<StyleAsset> = {}): StyleAsset {
  return {
    category: 'FORM_LOGO',
    colorMode: 'LIGHT',
    extension: 'SVG',
    resourceId: null,
    image: null,
    ...overrides,
  };
}

/** A part of the settings that Cognito provides, in its own form. */
export function createStyleDetail(overrides: Partial<StyleDetail> = {}): StyleDetail {
  const buttonColors = { backgroundColor: '0972d3ff', textColor: 'ffffffff' };
  return {
    managedLoginBrandingId: TEST_STYLE_ID,
    useCognitoProvidedValues: true,
    creationDate: CREATED_AT,
    lastModifiedDate: CREATED_AT,
    settings: {
      categories: {
        global: {
          colorSchemeMode: 'LIGHT',
          spacingDensity: 'REGULAR',
          pageHeader: { enabled: false },
        },
        form: { location: { horizontal: 'CENTER', vertical: 'CENTER' }, displayGraphics: true },
      },
      componentClasses: {
        buttons: { borderRadius: 8 },
        link: {
          lightMode: { defaults: { textColor: '0972d3ff' } },
          darkMode: { defaults: { textColor: '539fe5ff' } },
        },
      },
      components: {
        favicon: { enabledTypes: ['ICO', 'SVG'] },
        form: { logo: { enabled: false, location: 'CENTER' } },
        pageBackground: {
          image: { enabled: true },
          lightMode: { color: 'ffffffff' },
          darkMode: { color: '0f1b2aff' },
        },
        primaryButton: {
          lightMode: { defaults: buttonColors },
          darkMode: { defaults: { ...buttonColors, backgroundColor: '539fe5ff' } },
        },
      },
    },
    assets: [
      createStyleAsset(),
      createStyleAsset({ colorMode: 'DARK' }),
      createStyleAsset({ category: 'FAVICON_ICO', extension: 'ICO' }),
      createStyleAsset({ category: 'IDP_BUTTON_ICON', resourceId: 'Google' }),
    ],
    ...overrides,
  };
}
