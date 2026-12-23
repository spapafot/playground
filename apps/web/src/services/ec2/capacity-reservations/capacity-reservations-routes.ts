import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { capacityReservationPaths } from './capacity-reservations-paths';

const CapacityReservationListPage = lazy(async () => ({
  default: (await import('./CapacityReservationListPage')).CapacityReservationListPage,
}));
const CapacityReservationDetailPage = lazy(async () => ({
  default: (await import('./CapacityReservationDetailPage')).CapacityReservationDetailPage,
}));
const CreateCapacityReservationPage = lazy(async () => ({
  default: (await import('./CreateCapacityReservationPage')).CreateCapacityReservationPage,
}));
const PurchaseCapacityBlockPage = lazy(async () => ({
  default: (await import('./PurchaseCapacityBlockPage')).PurchaseCapacityBlockPage,
}));

const LIST_BREADCRUMB: Breadcrumb = {
  text: 'Capacity Reservations',
  href: capacityReservationPaths.list,
};

// Static segments such as "create" come before the routes with a parameter.
export const capacityReservationsRoutes: ServiceRoute[] = [
  {
    path: capacityReservationPaths.list,
    component: CapacityReservationListPage,
    pageTitle: () => 'Capacity Reservations',
    breadcrumbs: () => [LIST_BREADCRUMB],
  },
  {
    path: capacityReservationPaths.create,
    component: CreateCapacityReservationPage,
    pageTitle: () => 'Create Capacity Reservation',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Create Capacity Reservation', href: capacityReservationPaths.create },
    ],
    closesNavigation: true,
  },
  {
    path: capacityReservationPaths.purchaseBlock,
    component: PurchaseCapacityBlockPage,
    pageTitle: () => 'Purchase Capacity Blocks for ML',
    breadcrumbs: () => [
      LIST_BREADCRUMB,
      { text: 'Purchase Capacity Blocks for ML', href: capacityReservationPaths.purchaseBlock },
    ],
    closesNavigation: true,
  },
  {
    path: capacityReservationPaths.detailPattern,
    component: CapacityReservationDetailPage,
    pageTitle: ({ capacityReservationId }) => capacityReservationId ?? 'Capacity Reservation',
    breadcrumbs: ({ capacityReservationId = '' }) => [
      LIST_BREADCRUMB,
      {
        text: capacityReservationId,
        href: capacityReservationPaths.detail(capacityReservationId),
      },
    ],
  },
];
