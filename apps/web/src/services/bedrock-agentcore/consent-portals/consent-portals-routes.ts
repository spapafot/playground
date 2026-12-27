import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { agentCorePaths } from '../agentcore-paths';
import { consentPortalPaths } from './consent-portals-paths';
import { ConsentPortalBreadcrumbs } from './ConsentPortalBreadcrumbs';

const CreateConsentPortalPage = lazy(async () => ({
  default: (await import('./CreateConsentPortalPage')).CreateConsentPortalPage,
}));
const EditConsentPortalPage = lazy(async () => ({
  default: (await import('./EditConsentPortalPage')).EditConsentPortalPage,
}));
const ConsentPortalDetailsPage = lazy(async () => ({
  default: (await import('./ConsentPortalDetailsPage')).ConsentPortalDetailsPage,
}));

const CREATE_TITLE = 'Create consent portal';
const OUTBOUND_AUTH_CRUMB: Breadcrumb = {
  text: 'Outbound Auth',
  href: agentCorePaths.outboundAuth,
};

const portalId = (params: RouteParams) => params.portalId ?? '';

function portalCrumbs(params: RouteParams): Breadcrumb[] {
  const id = portalId(params);
  return [OUTBOUND_AUTH_CRUMB, { text: id, href: consentPortalPaths.portal(id) }];
}

/** Static segments ("create") come before the parameter routes. */
export const consentPortalsRoutes: ServiceRoute[] = [
  {
    path: consentPortalPaths.createPortal,
    component: CreateConsentPortalPage,
    pageTitle: () => CREATE_TITLE,
    breadcrumbs: () => [
      OUTBOUND_AUTH_CRUMB,
      { text: CREATE_TITLE, href: consentPortalPaths.createPortal },
    ],
    closesNavigation: true,
  },
  {
    path: consentPortalPaths.editPortalPattern,
    component: EditConsentPortalPage,
    pageTitle: (params) => `Edit ${portalId(params)}`,
    breadcrumbs: (params) => [
      ...portalCrumbs(params),
      { text: 'Edit', href: consentPortalPaths.editPortal(portalId(params)) },
    ],
    breadcrumbGroup: ConsentPortalBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: consentPortalPaths.portalPattern,
    component: ConsentPortalDetailsPage,
    pageTitle: portalId,
    breadcrumbs: portalCrumbs,
    breadcrumbGroup: ConsentPortalBreadcrumbs,
  },
];
