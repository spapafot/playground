import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { amplifyPaths } from '../amplify-paths';

const AccessControlPage = lazy(async () => ({
  default: (await import('./AccessControlPage')).AccessControlPage,
}));
const EditAccessControlPage = lazy(async () => ({
  default: (await import('./EditAccessControlPage')).EditAccessControlPage,
}));
const NotificationsPage = lazy(async () => ({
  default: (await import('./NotificationsPage')).NotificationsPage,
}));
const EditNotificationsPage = lazy(async () => ({
  default: (await import('./EditNotificationsPage')).EditNotificationsPage,
}));
const DomainsPage = lazy(async () => ({
  default: (await import('./DomainsPage')).DomainsPage,
}));
const AddDomainPage = lazy(async () => ({
  default: (await import('./AddDomainPage')).AddDomainPage,
}));
const HeadersPage = lazy(async () => ({
  default: (await import('./HeadersPage')).HeadersPage,
}));
const RedirectsPage = lazy(async () => ({
  default: (await import('./RedirectsPage')).RedirectsPage,
}));
const EditRedirectsPage = lazy(async () => ({
  default: (await import('./EditRedirectsPage')).EditRedirectsPage,
}));
const FirewallPage = lazy(async () => ({
  default: (await import('./FirewallPage')).FirewallPage,
}));
const AddFirewallPage = lazy(async () => ({
  default: (await import('./AddFirewallPage')).AddFirewallPage,
}));

function appId(params: RouteParams): string {
  return params.appId ?? '';
}

/** Amplify draws its own header and crumbs; these feed the document title and search. */
export const hostingRoutes: ServiceRoute[] = [
  {
    path: '/amplify/apps/:appId/access',
    component: AccessControlPage,
    pageTitle: () => 'Access Control',
    breadcrumbs: (params) => [
      { text: 'Security: Access control', href: amplifyPaths.accessControl(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/access/edit',
    component: EditAccessControlPage,
    pageTitle: () => 'Edit Access Control',
    breadcrumbs: (params) => [
      { text: 'Manage access', href: amplifyPaths.editAccessControl(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/notifications',
    component: NotificationsPage,
    pageTitle: () => 'Build Notifications',
    breadcrumbs: (params) => [
      { text: 'Hosting: Notifications', href: amplifyPaths.notifications(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/notifications/edit',
    component: EditNotificationsPage,
    pageTitle: () => 'Edit Build Notifications',
    breadcrumbs: (params) => [
      { text: 'Manage notifications', href: amplifyPaths.editNotifications(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/domains',
    component: DomainsPage,
    pageTitle: () => 'Custom Domains',
    breadcrumbs: (params) => [
      { text: 'Hosting: Domain management', href: amplifyPaths.domains(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/domains/add',
    component: AddDomainPage,
    pageTitle: () => 'Add Custom Domain',
    breadcrumbs: (params) => [{ text: 'Add domain', href: amplifyPaths.addDomain(appId(params)) }],
  },
  {
    path: '/amplify/apps/:appId/headers',
    component: HeadersPage,
    pageTitle: () => 'Custom Headers',
    breadcrumbs: (params) => [
      { text: 'Hosting: Manage custom headers', href: amplifyPaths.headers(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/redirects',
    component: RedirectsPage,
    pageTitle: () => 'Rewrites and Redirects',
    breadcrumbs: (params) => [
      { text: 'Hosting: Rewrites and redirects', href: amplifyPaths.redirects(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/redirects/edit',
    component: EditRedirectsPage,
    pageTitle: () => 'Edit Rewrites and Redirects',
    breadcrumbs: (params) => [
      { text: 'Manage redirects', href: amplifyPaths.editRedirects(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/firewall',
    component: FirewallPage,
    pageTitle: () => 'Firewall',
    breadcrumbs: (params) => [
      { text: 'Security: Firewall', href: amplifyPaths.firewall(appId(params)) },
    ],
  },
  {
    path: '/amplify/apps/:appId/firewall/add',
    component: AddFirewallPage,
    pageTitle: () => 'Add Firewall',
    breadcrumbs: (params) => [
      { text: 'Add firewall', href: amplifyPaths.addFirewall(appId(params)) },
    ],
  },
];
