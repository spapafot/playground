import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { rdsPaths } from '../rds-paths';
import { crumb, id } from '../rds-route-helpers';

const ReservedInstancesPage = lazy(async () => ({
  default: (await import('./ReservedInstancesPage')).ReservedInstancesPage,
}));
const PurchaseReservedInstancePage = lazy(async () => ({
  default: (await import('./PurchaseReservedInstancePage')).PurchaseReservedInstancePage,
}));
const ReservedInstanceDetailsPage = lazy(async () => ({
  default: (await import('./ReservedInstanceDetailsPage')).ReservedInstanceDetailsPage,
}));
const CapacityReservationsPage = lazy(async () => ({
  default: (await import('./CapacityReservationsPage')).CapacityReservationsPage,
}));
const CreateCapacityReservationPage = lazy(async () => ({
  default: (await import('./CreateCapacityReservationPage')).CreateCapacityReservationPage,
}));
const CapacityReservationDetailsPage = lazy(async () => ({
  default: (await import('./CapacityReservationDetailsPage')).CapacityReservationDetailsPage,
}));

const RESERVED_INSTANCES = crumb('Reserved instances', rdsPaths.reservedInstances);
const CAPACITY_RESERVATIONS = crumb('Capacity reservations', rdsPaths.capacityReservations);

/** The reservations area's pages; static segments before params within each list. */
export const reservationsRoutes: ServiceRoute[] = [
  {
    path: rdsPaths.reservedInstances,
    component: ReservedInstancesPage,
    pageTitle: () => 'Reserved instances',
    breadcrumbs: () => [RESERVED_INSTANCES],
  },
  {
    path: rdsPaths.purchaseReservedInstance,
    component: PurchaseReservedInstancePage,
    pageTitle: () => 'Purchase reserved DB instance',
    breadcrumbs: () => [
      RESERVED_INSTANCES,
      crumb('Purchase reserved DB instance', rdsPaths.purchaseReservedInstance),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.reservedInstancePattern,
    component: ReservedInstanceDetailsPage,
    pageTitle: id,
    breadcrumbs: (params) => [
      RESERVED_INSTANCES,
      crumb(id(params), rdsPaths.reservedInstance(id(params))),
    ],
  },
  {
    path: rdsPaths.capacityReservations,
    component: CapacityReservationsPage,
    pageTitle: () => 'Capacity reservations',
    breadcrumbs: () => [CAPACITY_RESERVATIONS],
  },
  {
    path: rdsPaths.createCapacityReservation,
    component: CreateCapacityReservationPage,
    pageTitle: () => 'Create capacity reservation',
    breadcrumbs: () => [
      CAPACITY_RESERVATIONS,
      crumb('Create capacity reservation', rdsPaths.createCapacityReservation),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.capacityReservationPattern,
    component: CapacityReservationDetailsPage,
    pageTitle: id,
    breadcrumbs: (params) => [
      CAPACITY_RESERVATIONS,
      crumb(id(params), rdsPaths.capacityReservation(id(params))),
    ],
  },
];
