import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';

const VpcLinksPage = lazy(async () => ({
  default: (await import('./VpcLinksPage')).VpcLinksPage,
}));
const CreateVpcLinkPage = lazy(async () => ({
  default: (await import('./CreateVpcLinkPage')).CreateVpcLinkPage,
}));

export const VPC_LINKS_TITLE = 'VPC links';
const VPC_LINKS_BREADCRUMB: Breadcrumb = { text: VPC_LINKS_TITLE, href: apigatewayPaths.vpcLinks };

export const VPC_LINK_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.vpcLinks,
    component: VpcLinksPage,
    pageTitle: () => VPC_LINKS_TITLE,
    breadcrumbs: () => [VPC_LINKS_BREADCRUMB],
  },
  {
    path: apigatewayPaths.createVpcLink,
    component: CreateVpcLinkPage,
    pageTitle: () => 'Create VPC link',
    breadcrumbs: () => [
      VPC_LINKS_BREADCRUMB,
      { text: 'Create VPC link', href: apigatewayPaths.createVpcLink },
    ],
    closesNavigation: true,
  },
];
