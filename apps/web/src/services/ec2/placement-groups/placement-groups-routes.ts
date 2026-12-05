import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const PlacementGroupListPage = lazy(async () => ({
  default: (await import('./PlacementGroupListPage')).PlacementGroupListPage,
}));
const CreatePlacementGroupPage = lazy(async () => ({
  default: (await import('./CreatePlacementGroupPage')).CreatePlacementGroupPage,
}));

const PLACEMENT_GROUPS_BREADCRUMB: Breadcrumb = {
  text: 'Placement groups',
  href: ec2Paths.placementGroups,
};

// Static segments such as "create" come before the routes with a parameter.
export const placementGroupsRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.placementGroups,
    component: PlacementGroupListPage,
    pageTitle: () => 'Placement groups',
    breadcrumbs: () => [PLACEMENT_GROUPS_BREADCRUMB],
  },
  {
    path: ec2Paths.createPlacementGroup,
    component: CreatePlacementGroupPage,
    pageTitle: () => 'Create placement group',
    breadcrumbs: () => [
      PLACEMENT_GROUPS_BREADCRUMB,
      { text: 'Create placement group', href: ec2Paths.createPlacementGroup },
    ],
    closesNavigation: true,
  },
];
