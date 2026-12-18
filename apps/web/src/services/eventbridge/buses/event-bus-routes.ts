import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { eventbridgePaths } from '../eventbridge-paths';

const EventBusListPage = lazy(async () => ({
  default: (await import('./EventBusListPage')).EventBusListPage,
}));
const CreateEventBusPage = lazy(async () => ({
  default: (await import('./CreateEventBusPage')).CreateEventBusPage,
}));
const EventBusDetailPage = lazy(async () => ({
  default: (await import('./EventBusDetailPage')).EventBusDetailPage,
}));
const EditEventBusPage = lazy(async () => ({
  default: (await import('./EditEventBusPage')).EditEventBusPage,
}));
const EventBusPolicyPage = lazy(async () => ({
  default: (await import('./EventBusPolicyPage')).EventBusPolicyPage,
}));
const SendEventsPage = lazy(async () => ({
  default: (await import('../send-events/SendEventsPage')).SendEventsPage,
}));

const EVENT_BUSES_BREADCRUMB: Breadcrumb = {
  text: 'Event buses',
  href: eventbridgePaths.eventBuses,
};

function eventBusBreadcrumbs({ bus = '' }: RouteParams): Breadcrumb[] {
  return [EVENT_BUSES_BREADCRUMB, { text: bus, href: eventbridgePaths.eventBus(bus) }];
}

// The fixed paths come before the :bus pattern that would also match them
export const eventBusRoutes: ServiceRoute[] = [
  {
    path: eventbridgePaths.eventBuses,
    component: EventBusListPage,
    pageTitle: () => 'Event buses',
    breadcrumbs: () => [EVENT_BUSES_BREADCRUMB],
  },
  {
    path: eventbridgePaths.createEventBus,
    component: CreateEventBusPage,
    pageTitle: () => 'Create event bus',
    breadcrumbs: () => [
      EVENT_BUSES_BREADCRUMB,
      { text: 'Create event bus', href: eventbridgePaths.createEventBus },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.sendEventsPattern,
    component: SendEventsPage,
    pageTitle: () => 'Send events',
    breadcrumbs: () => [
      EVENT_BUSES_BREADCRUMB,
      { text: 'Send events', href: eventbridgePaths.sendEvents() },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.eventBusPattern,
    component: EventBusDetailPage,
    pageTitle: () => 'Event bus details',
    breadcrumbs: eventBusBreadcrumbs,
  },
  {
    path: eventbridgePaths.editEventBusPattern,
    component: EditEventBusPage,
    pageTitle: () => 'Edit event bus',
    breadcrumbs: (params) => [
      ...eventBusBreadcrumbs(params),
      { text: 'Edit event bus', href: eventbridgePaths.editEventBus(params.bus ?? '') },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.eventBusPolicyPattern,
    component: EventBusPolicyPage,
    pageTitle: () => 'Manage permissions',
    breadcrumbs: (params) => [
      ...eventBusBreadcrumbs(params),
      { text: 'Manage permissions', href: eventbridgePaths.eventBusPolicy(params.bus ?? '') },
    ],
    closesNavigation: true,
  },
];
