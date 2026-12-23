import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { spotRequestPaths } from './spot-requests-paths';

const SpotRequestListPage = lazy(async () => ({
  default: (await import('./SpotRequestListPage')).SpotRequestListPage,
}));
const SpotRequestDetailPage = lazy(async () => ({
  default: (await import('./SpotRequestDetailPage')).SpotRequestDetailPage,
}));
const CreateSpotFleetPage = lazy(async () => ({
  default: (await import('./CreateSpotFleetPage')).CreateSpotFleetPage,
}));
const SpotPricingHistoryPage = lazy(async () => ({
  default: (await import('./SpotPricingHistoryPage')).SpotPricingHistoryPage,
}));
const SpotPlacementScorePage = lazy(async () => ({
  default: (await import('./SpotPlacementScorePage')).SpotPlacementScorePage,
}));

const LIST_BREADCRUMB: Breadcrumb = { text: 'Spot Requests', href: spotRequestPaths.list };

// The routes with a fixed name come before the one with a parameter.
export const spotRequestsRoutes: ServiceRoute[] = [
  {
    path: spotRequestPaths.list,
    component: SpotRequestListPage,
    pageTitle: () => 'Spot Requests',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: spotRequestPaths.createFleetPattern,
    component: CreateSpotFleetPage,
    pageTitle: () => 'Create Spot Fleet request',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Create Spot Fleet request', href: spotRequestPaths.createFleet() },
    ],
    closesNavigation: true,
  },
  {
    path: spotRequestPaths.pricingHistory,
    component: SpotPricingHistoryPage,
    pageTitle: () => 'Spot Instance pricing history',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Pricing history', href: spotRequestPaths.pricingHistory },
    ],
  },
  {
    path: spotRequestPaths.placementScore,
    component: SpotPlacementScorePage,
    pageTitle: () => 'Spot placement score',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Spot placement score', href: spotRequestPaths.placementScore },
    ],
  },
  {
    path: spotRequestPaths.detailPattern,
    component: SpotRequestDetailPage,
    pageTitle: ({ requestId }) => requestId ?? 'Spot request',
    breadcrumbs: ({ requestId = '' }) => [
      LIST_BREADCRUMB,
      { text: requestId, href: spotRequestPaths.detail(requestId) },
    ],
  },
];
