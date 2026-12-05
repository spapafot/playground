import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { poolSectionRoute, poolSubRoute, routePoolId } from '../cognito-route-helpers';
import { providersPaths } from './providers-paths';

const IdentityProviderListPage = lazy(async () => ({
  default: (await import('./identity-providers/IdentityProviderListPage')).IdentityProviderListPage,
}));
const AddIdentityProviderPage = lazy(async () => ({
  default: (await import('./identity-providers/IdentityProviderFormPages')).AddIdentityProviderPage,
}));
const IdentityProviderDetailPage = lazy(async () => ({
  default: (await import('./identity-providers/IdentityProviderDetailPage'))
    .IdentityProviderDetailPage,
}));
const EditIdentityProviderPage = lazy(async () => ({
  default: (await import('./identity-providers/IdentityProviderFormPages'))
    .EditIdentityProviderPage,
}));
const ExtensionsPage = lazy(async () => ({
  default: (await import('./lambda-triggers/ExtensionsPage')).ExtensionsPage,
}));
const AddLambdaTriggerPage = lazy(async () => ({
  default: (await import('./lambda-triggers/LambdaTriggerFormPages')).AddLambdaTriggerPage,
}));
const EditLambdaTriggerPage = lazy(async () => ({
  default: (await import('./lambda-triggers/LambdaTriggerFormPages')).EditLambdaTriggerPage,
}));

// The nav item and the breadcrumb say "external"; the page's H1 says "custom"
const PROVIDERS_TEXT = 'Social and external providers';
const EXTENSIONS_TEXT = 'Extensions';
const ADD_PROVIDER_TEXT = 'Add identity provider';
const EDIT_PROVIDER_TEXT = 'Edit identity provider';
const ADD_TRIGGER_TEXT = 'Add Lambda trigger';
const EDIT_TRIGGER_TEXT = 'Edit Lambda trigger';

function providerNameOf(params: RouteParams): string {
  return params.providerName ?? '';
}

function providerCrumb(params: RouteParams): Breadcrumb {
  const providerName = providerNameOf(params);
  return { text: providerName, href: providersPaths.provider(routePoolId(params), providerName) };
}

/** Social and custom identity providers, and Lambda triggers (Extensions). */
export const providersRoutes: ServiceRoute[] = [
  poolSectionRoute('providers', PROVIDERS_TEXT, IdentityProviderListPage),
  poolSubRoute({
    path: providersPaths.addProviderPattern,
    section: 'providers',
    sectionText: PROVIDERS_TEXT,
    component: AddIdentityProviderPage,
    pageTitle: () => ADD_PROVIDER_TEXT,
    crumbs: (params) => [
      { text: ADD_PROVIDER_TEXT, href: providersPaths.addProvider(routePoolId(params)) },
    ],
    closesNavigation: true,
  }),
  poolSubRoute({
    path: providersPaths.providerPattern,
    section: 'providers',
    sectionText: PROVIDERS_TEXT,
    component: IdentityProviderDetailPage,
    pageTitle: providerNameOf,
    crumbs: (params) => [providerCrumb(params)],
  }),
  poolSubRoute({
    path: providersPaths.editProviderPattern,
    section: 'providers',
    sectionText: PROVIDERS_TEXT,
    component: EditIdentityProviderPage,
    pageTitle: () => EDIT_PROVIDER_TEXT,
    crumbs: (params) => [
      providerCrumb(params),
      {
        text: EDIT_PROVIDER_TEXT,
        href: providersPaths.editProvider(routePoolId(params), providerNameOf(params)),
      },
    ],
    closesNavigation: true,
  }),
  poolSectionRoute('extensions', EXTENSIONS_TEXT, ExtensionsPage),
  poolSubRoute({
    path: providersPaths.addTriggerPattern,
    section: 'extensions',
    sectionText: EXTENSIONS_TEXT,
    component: AddLambdaTriggerPage,
    pageTitle: () => ADD_TRIGGER_TEXT,
    crumbs: (params) => [
      { text: ADD_TRIGGER_TEXT, href: providersPaths.addTrigger(routePoolId(params)) },
    ],
    closesNavigation: true,
  }),
  poolSubRoute({
    path: providersPaths.editTriggerPattern,
    section: 'extensions',
    sectionText: EXTENSIONS_TEXT,
    component: EditLambdaTriggerPage,
    pageTitle: () => EDIT_TRIGGER_TEXT,
    crumbs: (params) => [
      {
        text: EDIT_TRIGGER_TEXT,
        href: providersPaths.editTrigger(routePoolId(params), params.trigger ?? ''),
      },
    ],
    closesNavigation: true,
  }),
];
