import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { poolSectionRoute, poolSubRoute, routePoolId } from '../cognito-route-helpers';
import { applicationsPaths } from './applications-paths';
import { AppClientBreadcrumbs } from './app-clients/AppClientBreadcrumbs';

const AppClientListPage = lazy(async () => ({
  default: (await import('./app-clients/AppClientListPage')).AppClientListPage,
}));
const CreateAppClientPage = lazy(async () => ({
  default: (await import('./app-clients/CreateAppClientPage')).CreateAppClientPage,
}));
const AppClientDetailPage = lazy(async () => ({
  default: (await import('./app-clients/AppClientDetailPage')).AppClientDetailPage,
}));
const QuickSetupGuidePage = lazy(async () => ({
  default: (await import('./quick-setup/QuickSetupGuidePage')).QuickSetupGuidePage,
}));
const EditAppClientInformationPage = lazy(async () => ({
  default: (await import('./app-clients/EditAppClientInformationPage'))
    .EditAppClientInformationPage,
}));
const EditAttributePermissionsPage = lazy(async () => ({
  default: (await import('./app-clients/EditAttributePermissionsPage'))
    .EditAttributePermissionsPage,
}));
const EditLoginPagesPage = lazy(async () => ({
  default: (await import('./app-clients/EditLoginPagesPage')).EditLoginPagesPage,
}));
const ResourceServerListPage = lazy(async () => ({
  default: (await import('./resource-servers/ResourceServerListPage')).ResourceServerListPage,
}));
const CreateResourceServerPage = lazy(async () => ({
  default: (await import('./resource-servers/ResourceServerFormPages')).CreateResourceServerPage,
}));
const EditResourceServerPage = lazy(async () => ({
  default: (await import('./resource-servers/ResourceServerFormPages')).EditResourceServerPage,
}));
const DomainPage = lazy(async () => ({
  default: (await import('./domain/DomainPage')).DomainPage,
}));
const CreateDomainPage = lazy(async () => ({
  default: (await import('./domain/DomainFormPages')).CreateDomainPage,
}));
const EditDomainPage = lazy(async () => ({
  default: (await import('./domain/DomainFormPages')).EditDomainPage,
}));
const CreateCustomDomainPage = lazy(async () => ({
  default: (await import('./domain/CustomDomainFormPages')).CreateCustomDomainPage,
}));
const EditCustomDomainPage = lazy(async () => ({
  default: (await import('./domain/CustomDomainFormPages')).EditCustomDomainPage,
}));
const EditIssuerPage = lazy(async () => ({
  default: (await import('./domain/DomainFormPages')).EditIssuerPage,
}));
const ManagedLoginPage = lazy(async () => ({
  default: (await import('./managed-login/ManagedLoginPage')).ManagedLoginPage,
}));
const CreateStylePage = lazy(async () => ({
  default: (await import('./managed-login/ManagedLoginFormPages')).CreateStylePage,
}));
const StylePage = lazy(async () => ({
  default: (await import('./managed-login/style-page/StylePage')).StylePage,
}));
const StyleEditorPage = lazy(async () => ({
  default: (await import('./managed-login/style-editor/StyleEditorPage')).StyleEditorPage,
}));
const CreateTermsPage = lazy(async () => ({
  default: (await import('./managed-login/ManagedLoginFormPages')).CreateTermsPage,
}));
const EditHostedUiPage = lazy(async () => ({
  default: (await import('./managed-login/ManagedLoginFormPages')).EditHostedUiPage,
}));

const APP_CLIENTS_TEXT = 'App clients';
const RESOURCE_SERVERS_TEXT = 'Resource servers';
const DOMAIN_TEXT = 'Domain';
const MANAGED_LOGIN_TEXT = 'Managed login';

function styleTitle(params: RouteParams): string {
  return `Style: ${params.styleId ?? ''}`;
}

function styleCrumb(params: RouteParams): Breadcrumb {
  return {
    text: styleTitle(params),
    href: applicationsPaths.style(routePoolId(params), params.styleId ?? ''),
  };
}

function clientIdOf(params: RouteParams): string {
  return params.clientId ?? '';
}

function clientCrumb(params: RouteParams): Breadcrumb {
  const clientId = clientIdOf(params);
  return { text: clientId, href: applicationsPaths.appClient(routePoolId(params), clientId) };
}

/** A form page: one crumb after its section, the side navigation closed. */
function formRoute(options: {
  path: string;
  section: Parameters<typeof poolSubRoute>[0]['section'];
  sectionText: string;
  component: ServiceRoute['component'];
  title: string;
  href: (poolId: string) => string;
}): ServiceRoute {
  return poolSubRoute({
    path: options.path,
    section: options.section,
    sectionText: options.sectionText,
    component: options.component,
    pageTitle: () => options.title,
    crumbs: (params) => [{ text: options.title, href: options.href(routePoolId(params)) }],
    closesNavigation: true,
  });
}

/** App clients, resource servers, the domain and managed login. Static segments come first. */
export const applicationsRoutes: ServiceRoute[] = [
  poolSectionRoute('appClients', APP_CLIENTS_TEXT, AppClientListPage),
  formRoute({
    path: applicationsPaths.createAppClientPattern,
    section: 'appClients',
    sectionText: APP_CLIENTS_TEXT,
    component: CreateAppClientPage,
    title: 'Create app client',
    href: applicationsPaths.createAppClient,
  }),
  poolSubRoute({
    path: applicationsPaths.appClientPattern,
    section: 'appClients',
    sectionText: APP_CLIENTS_TEXT,
    component: AppClientDetailPage,
    pageTitle: clientIdOf,
    crumbs: (params) => [clientCrumb(params)],
    breadcrumbGroup: AppClientBreadcrumbs,
  }),
  poolSubRoute({
    path: applicationsPaths.quickSetupGuidePattern,
    section: 'appClients',
    sectionText: APP_CLIENTS_TEXT,
    component: QuickSetupGuidePage,
    pageTitle: () => 'Quick setup guide',
    crumbs: (params) => [
      clientCrumb(params),
      {
        text: 'Quick setup guide',
        href: applicationsPaths.quickSetupGuide(routePoolId(params), clientIdOf(params)),
      },
    ],
    breadcrumbGroup: AppClientBreadcrumbs,
  }),
  poolSubRoute({
    path: applicationsPaths.editAppClientInformationPattern,
    section: 'appClients',
    sectionText: APP_CLIENTS_TEXT,
    component: EditAppClientInformationPage,
    pageTitle: () => 'Edit app client information',
    crumbs: (params) => [
      clientCrumb(params),
      {
        text: 'Edit app client information',
        href: applicationsPaths.editAppClientInformation(routePoolId(params), clientIdOf(params)),
      },
    ],
    closesNavigation: true,
    breadcrumbGroup: AppClientBreadcrumbs,
  }),
  poolSubRoute({
    path: applicationsPaths.editLoginPagesPattern,
    section: 'appClients',
    sectionText: APP_CLIENTS_TEXT,
    component: EditLoginPagesPage,
    pageTitle: () => 'Edit login pages',
    crumbs: (params) => [
      clientCrumb(params),
      {
        text: 'Edit login pages',
        href: applicationsPaths.editLoginPages(routePoolId(params), clientIdOf(params)),
      },
    ],
    closesNavigation: true,
    breadcrumbGroup: AppClientBreadcrumbs,
  }),
  poolSubRoute({
    path: applicationsPaths.editAttributePermissionsPattern,
    section: 'appClients',
    sectionText: APP_CLIENTS_TEXT,
    component: EditAttributePermissionsPage,
    pageTitle: () => 'Edit attribute permissions',
    crumbs: (params) => [
      clientCrumb(params),
      {
        text: 'Edit attribute permissions',
        href: applicationsPaths.editAttributePermissions(routePoolId(params), clientIdOf(params)),
      },
    ],
    closesNavigation: true,
    breadcrumbGroup: AppClientBreadcrumbs,
  }),
  poolSectionRoute('resourceServers', RESOURCE_SERVERS_TEXT, ResourceServerListPage),
  formRoute({
    path: applicationsPaths.createResourceServerPattern,
    section: 'resourceServers',
    sectionText: RESOURCE_SERVERS_TEXT,
    component: CreateResourceServerPage,
    title: 'Create resource server',
    href: applicationsPaths.createResourceServer,
  }),
  poolSubRoute({
    path: applicationsPaths.editResourceServerPattern,
    section: 'resourceServers',
    sectionText: RESOURCE_SERVERS_TEXT,
    component: EditResourceServerPage,
    pageTitle: () => 'Edit resource server',
    crumbs: (params) => [
      {
        text: 'Edit resource server',
        href: applicationsPaths.editResourceServer(routePoolId(params), params.identifier ?? ''),
      },
    ],
    closesNavigation: true,
  }),
  poolSectionRoute('domain', DOMAIN_TEXT, DomainPage),
  formRoute({
    path: applicationsPaths.createDomainPattern,
    section: 'domain',
    sectionText: DOMAIN_TEXT,
    component: CreateDomainPage,
    title: 'Create Cognito domain',
    href: applicationsPaths.createDomain,
  }),
  formRoute({
    path: applicationsPaths.editDomainPattern,
    section: 'domain',
    sectionText: DOMAIN_TEXT,
    component: EditDomainPage,
    title: 'Edit Cognito domain',
    href: applicationsPaths.editDomain,
  }),
  formRoute({
    path: applicationsPaths.createCustomDomainPattern,
    section: 'domain',
    sectionText: DOMAIN_TEXT,
    component: CreateCustomDomainPage,
    title: 'Create custom domain',
    href: applicationsPaths.createCustomDomain,
  }),
  formRoute({
    path: applicationsPaths.editCustomDomainPattern,
    section: 'domain',
    sectionText: DOMAIN_TEXT,
    component: EditCustomDomainPage,
    title: 'Edit custom domain',
    href: applicationsPaths.editCustomDomain,
  }),
  formRoute({
    path: applicationsPaths.editIssuerPattern,
    section: 'domain',
    sectionText: DOMAIN_TEXT,
    component: EditIssuerPage,
    title: 'Edit issuer',
    href: applicationsPaths.editIssuer,
  }),
  poolSectionRoute('managedLogin', MANAGED_LOGIN_TEXT, ManagedLoginPage),
  formRoute({
    path: applicationsPaths.createStylePattern,
    section: 'managedLogin',
    sectionText: MANAGED_LOGIN_TEXT,
    component: CreateStylePage,
    title: 'Create a style',
    href: applicationsPaths.createStyle,
  }),
  poolSubRoute({
    path: applicationsPaths.stylePattern,
    section: 'managedLogin',
    sectionText: MANAGED_LOGIN_TEXT,
    component: StylePage,
    pageTitle: styleTitle,
    crumbs: (params) => [styleCrumb(params)],
  }),
  poolSubRoute({
    path: applicationsPaths.editStylePattern,
    section: 'managedLogin',
    sectionText: MANAGED_LOGIN_TEXT,
    component: StyleEditorPage,
    pageTitle: () => 'Branding editor',
    crumbs: (params) => [
      styleCrumb(params),
      {
        text: 'Branding editor',
        href: applicationsPaths.editStyle(routePoolId(params), params.styleId ?? ''),
      },
    ],
    closesNavigation: true,
  }),
  formRoute({
    path: applicationsPaths.createTermsPattern,
    section: 'managedLogin',
    sectionText: MANAGED_LOGIN_TEXT,
    component: CreateTermsPage,
    title: 'Create terms document',
    href: applicationsPaths.createTerms,
  }),
  formRoute({
    path: applicationsPaths.editHostedUiPattern,
    section: 'managedLogin',
    sectionText: MANAGED_LOGIN_TEXT,
    component: EditHostedUiPage,
    title: 'Edit Hosted UI (classic) customization',
    href: applicationsPaths.editHostedUi,
  }),
];
