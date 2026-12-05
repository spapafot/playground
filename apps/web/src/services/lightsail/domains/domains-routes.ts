import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { lightsailPaths } from '../lightsail-paths';
import { crumb, name } from '../lightsail-route-helpers';

const DomainsPage = lazy(async () => ({
  default: (await import('./DomainsPage')).DomainsPage,
}));
const CreateDomainPage = lazy(async () => ({
  default: (await import('./CreateDomainPage')).CreateDomainPage,
}));
const DomainPage = lazy(async () => ({
  default: (await import('./DomainPage')).DomainPage,
}));
const CertificatesPage = lazy(async () => ({
  default: (await import('./CertificatesPage')).CertificatesPage,
}));
const CreateCertificatePage = lazy(async () => ({
  default: (await import('./CreateCertificatePage')).CreateCertificatePage,
}));

const DOMAINS = crumb('Domains & DNS', lightsailPaths.domains);
const CERTIFICATES = crumb('Certificates', lightsailPaths.certificates);

/** Domains & DNS (DNS zones) and SSL/TLS certificates. Static segments ("create") before ":name". */
export const domainsRoutes: ServiceRoute[] = [
  {
    path: lightsailPaths.domains,
    component: DomainsPage,
    pageTitle: () => 'Domains & DNS',
    breadcrumbs: () => [DOMAINS],
  },
  {
    path: lightsailPaths.createDomain,
    component: CreateDomainPage,
    pageTitle: () => 'Create a DNS zone',
    breadcrumbs: () => [DOMAINS, crumb('Create a DNS zone', lightsailPaths.createDomain)],
    closesNavigation: true,
  },
  {
    path: lightsailPaths.domainPattern,
    component: DomainPage,
    pageTitle: (params) => `${name(params)} | Domains & DNS`,
    breadcrumbs: (params) => [DOMAINS, crumb(name(params), lightsailPaths.domain(name(params)))],
  },
  {
    path: lightsailPaths.certificates,
    component: CertificatesPage,
    pageTitle: () => 'SSL/TLS certificates',
    breadcrumbs: () => [CERTIFICATES],
  },
  {
    path: lightsailPaths.createCertificate,
    component: CreateCertificatePage,
    pageTitle: () => 'Create a certificate',
    breadcrumbs: () => [
      CERTIFICATES,
      crumb('Create a certificate', lightsailPaths.createCertificate),
    ],
    closesNavigation: true,
  },
];
