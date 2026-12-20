import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';
import { isDomainKind } from './domain-name-format';

const DomainNamesPage = lazy(async () => ({
  default: (await import('./DomainNamesPage')).DomainNamesPage,
}));
const CreateDomainNamePage = lazy(async () => ({
  default: (await import('./CreateDomainNamePage')).CreateDomainNamePage,
}));
const DomainNameDetailPage = lazy(async () => ({
  default: (await import('./DomainNameDetailPage')).DomainNameDetailPage,
}));

export const DOMAIN_NAMES_TITLE = 'Custom domain names';
const DOMAIN_NAMES_BREADCRUMB: Breadcrumb = {
  text: DOMAIN_NAMES_TITLE,
  href: apigatewayPaths.domainNames,
};

/** A private REST domain name's key is name+ID; pages show the name. */
function domainNameOf(domainKey: string | undefined): string {
  return (domainKey ?? '').split('+')[0] ?? '';
}

export const DOMAIN_NAME_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.domainNames,
    component: DomainNamesPage,
    pageTitle: () => DOMAIN_NAMES_TITLE,
    breadcrumbs: () => [DOMAIN_NAMES_BREADCRUMB],
  },
  {
    path: apigatewayPaths.createDomainName,
    component: CreateDomainNamePage,
    pageTitle: () => `Add domain name | ${DOMAIN_NAMES_TITLE}`,
    breadcrumbs: () => [
      DOMAIN_NAMES_BREADCRUMB,
      { text: 'Add domain name', href: apigatewayPaths.createDomainName },
    ],
    closesNavigation: true,
  },
  {
    path: apigatewayPaths.domainNamePattern,
    component: DomainNameDetailPage,
    pageTitle: (params) => `${domainNameOf(params.domainKey)} | ${DOMAIN_NAMES_TITLE}`,
    breadcrumbs: (params) => [
      DOMAIN_NAMES_BREADCRUMB,
      {
        text: domainNameOf(params.domainKey),
        href: isDomainKind(params.kind)
          ? apigatewayPaths.domainName(params.kind, params.domainKey ?? '')
          : apigatewayPaths.domainNames,
      },
    ],
  },
];
