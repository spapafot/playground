import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { iamPaths } from '../iam-paths';

const IdentityProviderListPage = lazy(async () => ({
  default: (await import('./IdentityProviderListPage')).IdentityProviderListPage,
}));
const AddIdentityProviderPage = lazy(async () => ({
  default: (await import('./AddIdentityProviderPage')).AddIdentityProviderPage,
}));
const IdentityProviderDetailPage = lazy(async () => ({
  default: (await import('./IdentityProviderDetailPage')).IdentityProviderDetailPage,
}));

export const IDENTITY_PROVIDERS_TITLE = 'Identity providers';
const ADD_PROVIDER_TITLE = 'Add an Identity provider';
const IDENTITY_PROVIDERS_BREADCRUMB: Breadcrumb = {
  text: IDENTITY_PROVIDERS_TITLE,
  href: iamPaths.identityProviders,
};
const PROVIDER_ARN_MARKER = /:(?:saml|oidc)-provider\//;

/** The provider name (SAML) or URL host and path (OIDC) after the ARN's resource type. */
function providerName(params: RouteParams): string {
  const arn = params.arn ?? '';
  const match = PROVIDER_ARN_MARKER.exec(arn);
  return match ? arn.slice(match.index + match[0].length) : arn;
}

export const IDENTITY_PROVIDER_ROUTES: ServiceRoute[] = [
  {
    path: iamPaths.identityProviders,
    component: IdentityProviderListPage,
    pageTitle: () => IDENTITY_PROVIDERS_TITLE,
    breadcrumbs: () => [IDENTITY_PROVIDERS_BREADCRUMB],
  },
  {
    path: iamPaths.addIdentityProvider,
    component: AddIdentityProviderPage,
    pageTitle: () => ADD_PROVIDER_TITLE,
    breadcrumbs: () => [
      IDENTITY_PROVIDERS_BREADCRUMB,
      { text: 'Add provider', href: iamPaths.addIdentityProvider },
    ],
    closesNavigation: true,
  },
  {
    path: iamPaths.identityProviderPattern,
    component: IdentityProviderDetailPage,
    pageTitle: providerName,
    breadcrumbs: (params) => [
      IDENTITY_PROVIDERS_BREADCRUMB,
      { text: providerName(params), href: iamPaths.identityProvider(params.arn ?? '') },
    ],
  },
];
