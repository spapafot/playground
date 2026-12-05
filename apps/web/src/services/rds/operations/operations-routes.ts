import { lazy } from 'react';

import { rdsPaths } from '../rds-paths';
import { crumb, name } from '../rds-route-helpers';
import type { ServiceRoute } from '../../types';

const DashboardPage = lazy(async () => ({
  default: (await import('./DashboardPage')).DashboardPage,
}));
const EventsPage = lazy(async () => ({ default: (await import('./EventsPage')).EventsPage }));
const EventSubscriptionsPage = lazy(async () => ({
  default: (await import('./EventSubscriptionsPage')).EventSubscriptionsPage,
}));
const CreateEventSubscriptionPage = lazy(async () => ({
  default: (await import('./CreateEventSubscriptionPage')).CreateEventSubscriptionPage,
}));
const EditEventSubscriptionPage = lazy(async () => ({
  default: (await import('./EditEventSubscriptionPage')).EditEventSubscriptionPage,
}));
const RecommendationsPage = lazy(async () => ({
  default: (await import('./RecommendationsPage')).RecommendationsPage,
}));
const CertificateUpdatePage = lazy(async () => ({
  default: (await import('./CertificateUpdatePage')).CertificateUpdatePage,
}));

const SUBSCRIPTIONS = crumb('Event subscriptions', rdsPaths.eventSubscriptions);

/** The operations area's pages; static segments before params within each list. */
export const operationsRoutes: ServiceRoute[] = [
  {
    path: rdsPaths.dashboard,
    component: DashboardPage,
    pageTitle: () => 'Dashboard',
    breadcrumbs: () => [crumb('Dashboard', rdsPaths.dashboard)],
  },
  {
    path: rdsPaths.events,
    component: EventsPage,
    pageTitle: () => 'Event List',
    breadcrumbs: () => [crumb('Events', rdsPaths.events)],
  },
  {
    path: rdsPaths.eventSubscriptions,
    component: EventSubscriptionsPage,
    pageTitle: () => 'Event Subscriptions',
    breadcrumbs: () => [SUBSCRIPTIONS],
  },
  {
    path: rdsPaths.createEventSubscription,
    component: CreateEventSubscriptionPage,
    pageTitle: () => 'Create event subscription',
    breadcrumbs: () => [
      SUBSCRIPTIONS,
      crumb('Create event subscription', rdsPaths.createEventSubscription),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.editEventSubscriptionPattern,
    component: EditEventSubscriptionPage,
    pageTitle: () => 'Edit event subscription',
    // There is no subscription details page, so the form's name is the last crumb
    breadcrumbs: (params) => [
      SUBSCRIPTIONS,
      crumb('Edit event subscription', rdsPaths.editEventSubscription(name(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.recommendations,
    component: RecommendationsPage,
    pageTitle: () => 'Recommendations',
    breadcrumbs: () => [crumb('Recommendations', rdsPaths.recommendations)],
  },
  {
    path: rdsPaths.certificateUpdate,
    component: CertificateUpdatePage,
    pageTitle: () => 'Certificate update',
    breadcrumbs: () => [crumb('Certificate update', rdsPaths.certificateUpdate)],
  },
];
