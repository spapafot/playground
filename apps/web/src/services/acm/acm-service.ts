import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { ACM_BASE_PATH, acmPaths } from './acm-paths';

const CertificatesPage = lazy(async () => ({
  default: (await import('./list/CertificatesPage')).CertificatesPage,
}));
const RequestCertificatePage = lazy(async () => ({
  default: (await import('./request/RequestCertificatePage')).RequestCertificatePage,
}));
const ImportCertificatePage = lazy(async () => ({
  default: (await import('./import/ImportCertificatePage')).ImportCertificatePage,
}));
const ReimportCertificatePage = lazy(async () => ({
  default: (await import('./import/ReimportCertificatePage')).ReimportCertificatePage,
}));
const CertificatePage = lazy(async () => ({
  default: (await import('./details/CertificatePage')).CertificatePage,
}));
const CreateDnsRecordsPage = lazy(async () => ({
  default: (await import('./dns-records/CreateDnsRecordsPage')).CreateDnsRecordsPage,
}));

const CERTIFICATES_TITLE = 'Certificates';
const REQUEST_TITLE = 'Request public certificate';
const IMPORT_TITLE = 'Import certificate';
const REIMPORT_TITLE = 'Reimport certificate';
const CERTIFICATES_BREADCRUMB: Breadcrumb = {
  text: CERTIFICATES_TITLE,
  href: acmPaths.certificates,
};

function certificateIdOf(params: RouteParams): string {
  return params.certificateId ?? '';
}

function certificateBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const certificateId = certificateIdOf(params);
  return [
    CERTIFICATES_BREADCRUMB,
    { text: certificateId, href: acmPaths.certificate(certificateId) },
  ];
}

export const acmService: ServiceDefinition = {
  id: 'acm',
  name: 'Certificate Manager',
  fullName: 'AWS Certificate Manager',
  documentTitleName: 'Certificate Manager',
  description: 'Request, import and manage the TLS certificates of your domain names',
  category: 'Security, Identity, & Compliance',
  icon: SERVICE_ICONS.acm,
  basePath: ACM_BASE_PATH,
  homePath: acmPaths.certificates,
  navItems: [
    { type: 'link', text: 'List certificates', href: acmPaths.certificates },
    { type: 'link', text: 'Request certificate', href: acmPaths.requestCertificate },
    { type: 'link', text: IMPORT_TITLE, href: acmPaths.importCertificate },
  ],
  routes: [
    {
      path: acmPaths.certificates,
      component: CertificatesPage,
      pageTitle: () => CERTIFICATES_TITLE,
      breadcrumbs: () => [CERTIFICATES_BREADCRUMB],
    },
    {
      path: acmPaths.requestCertificate,
      component: RequestCertificatePage,
      pageTitle: () => REQUEST_TITLE,
      breadcrumbs: () => [
        CERTIFICATES_BREADCRUMB,
        { text: REQUEST_TITLE, href: acmPaths.requestCertificate },
      ],
      closesNavigation: true,
    },
    {
      path: acmPaths.importCertificate,
      component: ImportCertificatePage,
      pageTitle: () => IMPORT_TITLE,
      breadcrumbs: () => [
        CERTIFICATES_BREADCRUMB,
        { text: IMPORT_TITLE, href: acmPaths.importCertificate },
      ],
      closesNavigation: true,
    },
    {
      path: acmPaths.certificatePattern,
      component: CertificatePage,
      pageTitle: (params) => `Certificate details | ${certificateIdOf(params)}`,
      breadcrumbs: certificateBreadcrumbs,
    },
    {
      path: acmPaths.createDnsRecordsPattern,
      component: CreateDnsRecordsPage,
      pageTitle: (params) => `Create DNS records | ${certificateIdOf(params)}`,
      breadcrumbs: (params) => [
        ...certificateBreadcrumbs(params),
        {
          text: 'Create DNS records in Amazon Route 53',
          href: acmPaths.createDnsRecords(certificateIdOf(params)),
        },
      ],
      closesNavigation: true,
    },
    {
      path: acmPaths.reimportCertificatePattern,
      component: ReimportCertificatePage,
      pageTitle: () => REIMPORT_TITLE,
      breadcrumbs: (params) => [
        ...certificateBreadcrumbs(params),
        {
          text: REIMPORT_TITLE,
          href: acmPaths.reimportCertificate(certificateIdOf(params)),
        },
      ],
      closesNavigation: true,
    },
  ],
};
