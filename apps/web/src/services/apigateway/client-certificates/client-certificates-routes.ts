import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';

const ClientCertificatesPage = lazy(async () => ({
  default: (await import('./ClientCertificatesPage')).ClientCertificatesPage,
}));
const ClientCertificateDetailPage = lazy(async () => ({
  default: (await import('./ClientCertificateDetailPage')).ClientCertificateDetailPage,
}));

export const CLIENT_CERTIFICATES_TITLE = 'Client certificates';
const CLIENT_CERTIFICATES_BREADCRUMB: Breadcrumb = {
  text: CLIENT_CERTIFICATES_TITLE,
  href: apigatewayPaths.clientCertificates,
};

export const CLIENT_CERTIFICATE_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.clientCertificates,
    component: ClientCertificatesPage,
    pageTitle: () => CLIENT_CERTIFICATES_TITLE,
    breadcrumbs: () => [CLIENT_CERTIFICATES_BREADCRUMB],
  },
  {
    path: apigatewayPaths.clientCertificatePattern,
    component: ClientCertificateDetailPage,
    pageTitle: (params) => `${params.certificateId ?? ''} | ${CLIENT_CERTIFICATES_TITLE}`,
    breadcrumbs: (params) => [
      CLIENT_CERTIFICATES_BREADCRUMB,
      {
        text: params.certificateId ?? '',
        href: apigatewayPaths.clientCertificate(params.certificateId ?? ''),
      },
    ],
  },
];
