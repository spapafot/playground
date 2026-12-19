import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { iamPaths } from '../iam-paths';

const CredentialReportPage = lazy(async () => ({
  default: (await import('./CredentialReportPage')).CredentialReportPage,
}));

export const CREDENTIAL_REPORT_TITLE = 'Credential report';

export const CREDENTIAL_REPORT_ROUTES: ServiceRoute[] = [
  {
    path: iamPaths.credentialReport,
    component: CredentialReportPage,
    pageTitle: () => CREDENTIAL_REPORT_TITLE,
    breadcrumbs: () => [{ text: CREDENTIAL_REPORT_TITLE, href: iamPaths.credentialReport }],
  },
];
