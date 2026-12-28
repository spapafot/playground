import { DEFAULT_REGION } from '../../../config';
import { cognitoPaths } from '../cognito-paths';

export const TAB_SEARCH_PARAM = 'tab';
export const MANAGED_LOGIN_TABS = { managedLogin: 'managed-login', hostedUi: 'hosted-ui' } as const;
export type ManagedLoginTab = (typeof MANAGED_LOGIN_TABS)[keyof typeof MANAGED_LOGIN_TABS];

const APP_CLIENTS_PATTERN = cognitoPaths.sectionPattern('appClients');
const APP_CLIENT_PATTERN = `${APP_CLIENTS_PATTERN}/:clientId`;
const RESOURCE_SERVERS_PATTERN = cognitoPaths.sectionPattern('resourceServers');
const DOMAIN_PATTERN = cognitoPaths.sectionPattern('domain');
const MANAGED_LOGIN_PATTERN = cognitoPaths.sectionPattern('managedLogin');

// The console's own segments where they were captured (".../domain/cognito/edit/branding")
const CREATE_SEGMENT = 'create';
const EDIT_INFORMATION_SEGMENT = 'edit/app-client-information';
const EDIT_LOGIN_PAGES_SEGMENT = 'edit/login-pages';
const EDIT_ATTRIBUTES_SEGMENT = 'edit/attribute-permissions';
const QUICK_SETUP_SEGMENT = 'quick-setup-guide';
const CREATE_DOMAIN_SEGMENT = 'cognito/create';
const EDIT_DOMAIN_SEGMENT = 'cognito/edit/branding';
const CREATE_CUSTOM_DOMAIN_SEGMENT = 'custom/create';
const EDIT_CUSTOM_DOMAIN_SEGMENT = 'custom/edit';
const EDIT_ISSUER_SEGMENT = 'issuer/edit';
const EDIT_STYLE_SEGMENT = 'edit';
const CREATE_STYLE_SEGMENT = 'styles/create';
const CREATE_TERMS_SEGMENT = 'terms/create';
const EDIT_HOSTED_UI_SEGMENT = 'hosted-ui/edit';

function appClientPath(poolId: string, clientId: string): string {
  return `${cognitoPaths.section(poolId, 'appClients')}/${encodeURIComponent(clientId)}`;
}

/** Paths of the applications area's pages; the list pages come from cognitoPaths.section. */
export const applicationsPaths = {
  appClients: (poolId: string) => cognitoPaths.section(poolId, 'appClients'),
  createAppClientPattern: `${APP_CLIENTS_PATTERN}/${CREATE_SEGMENT}`,
  createAppClient: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'appClients')}/${CREATE_SEGMENT}`,
  appClientPattern: APP_CLIENT_PATTERN,
  appClient: appClientPath,
  quickSetupGuidePattern: `${APP_CLIENT_PATTERN}/${QUICK_SETUP_SEGMENT}`,
  quickSetupGuide: (poolId: string, clientId: string) =>
    `${appClientPath(poolId, clientId)}/${QUICK_SETUP_SEGMENT}`,
  editAppClientInformationPattern: `${APP_CLIENT_PATTERN}/${EDIT_INFORMATION_SEGMENT}`,
  editAppClientInformation: (poolId: string, clientId: string) =>
    `${appClientPath(poolId, clientId)}/${EDIT_INFORMATION_SEGMENT}`,
  editLoginPagesPattern: `${APP_CLIENT_PATTERN}/${EDIT_LOGIN_PAGES_SEGMENT}`,
  editLoginPages: (poolId: string, clientId: string) =>
    `${appClientPath(poolId, clientId)}/${EDIT_LOGIN_PAGES_SEGMENT}`,
  editAttributePermissionsPattern: `${APP_CLIENT_PATTERN}/${EDIT_ATTRIBUTES_SEGMENT}`,
  editAttributePermissions: (poolId: string, clientId: string) =>
    `${appClientPath(poolId, clientId)}/${EDIT_ATTRIBUTES_SEGMENT}`,

  resourceServers: (poolId: string) => cognitoPaths.section(poolId, 'resourceServers'),
  createResourceServerPattern: `${RESOURCE_SERVERS_PATTERN}/${CREATE_SEGMENT}`,
  createResourceServer: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'resourceServers')}/${CREATE_SEGMENT}`,
  editResourceServerPattern: `${RESOURCE_SERVERS_PATTERN}/:identifier/edit`,
  /** Identifiers are often URLs, so they are encoded as one segment. */
  editResourceServer: (poolId: string, identifier: string) =>
    `${cognitoPaths.section(poolId, 'resourceServers')}/${encodeURIComponent(identifier)}/edit`,

  domain: (poolId: string) => cognitoPaths.section(poolId, 'domain'),
  createDomainPattern: `${DOMAIN_PATTERN}/${CREATE_DOMAIN_SEGMENT}`,
  createDomain: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'domain')}/${CREATE_DOMAIN_SEGMENT}`,
  editDomainPattern: `${DOMAIN_PATTERN}/${EDIT_DOMAIN_SEGMENT}`,
  editDomain: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'domain')}/${EDIT_DOMAIN_SEGMENT}`,
  createCustomDomainPattern: `${DOMAIN_PATTERN}/${CREATE_CUSTOM_DOMAIN_SEGMENT}`,
  createCustomDomain: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'domain')}/${CREATE_CUSTOM_DOMAIN_SEGMENT}`,
  editCustomDomainPattern: `${DOMAIN_PATTERN}/${EDIT_CUSTOM_DOMAIN_SEGMENT}`,
  editCustomDomain: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'domain')}/${EDIT_CUSTOM_DOMAIN_SEGMENT}`,
  editIssuerPattern: `${DOMAIN_PATTERN}/${EDIT_ISSUER_SEGMENT}`,
  editIssuer: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'domain')}/${EDIT_ISSUER_SEGMENT}`,

  managedLogin: (poolId: string, tab?: ManagedLoginTab) => {
    const path = cognitoPaths.section(poolId, 'managedLogin');
    return tab ? `${path}?${TAB_SEARCH_PARAM}=${tab}` : path;
  },
  createStylePattern: `${MANAGED_LOGIN_PATTERN}/${CREATE_STYLE_SEGMENT}`,
  createStyle: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'managedLogin')}/${CREATE_STYLE_SEGMENT}`,
  stylePattern: `${MANAGED_LOGIN_PATTERN}/styles/:styleId`,
  style: (poolId: string, styleId: string) =>
    `${cognitoPaths.section(poolId, 'managedLogin')}/styles/${encodeURIComponent(styleId)}`,
  editStylePattern: `${MANAGED_LOGIN_PATTERN}/styles/:styleId/${EDIT_STYLE_SEGMENT}`,
  editStyle: (poolId: string, styleId: string) =>
    `${applicationsPaths.style(poolId, styleId)}/${EDIT_STYLE_SEGMENT}`,
  createTermsPattern: `${MANAGED_LOGIN_PATTERN}/${CREATE_TERMS_SEGMENT}`,
  createTerms: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'managedLogin')}/${CREATE_TERMS_SEGMENT}`,
  editHostedUiPattern: `${MANAGED_LOGIN_PATTERN}/${EDIT_HOSTED_UI_SEGMENT}`,
  editHostedUi: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'managedLogin')}/${EDIT_HOSTED_UI_SEGMENT}`,
};

/** The console shows the prefix domain as its full URL. */
export function cognitoDomainUrl(prefix: string): string {
  return `https://${prefix}.auth.${DEFAULT_REGION}.amazoncognito.com`;
}
