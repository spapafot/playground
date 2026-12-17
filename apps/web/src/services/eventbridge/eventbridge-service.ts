import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { BUS_QUERY_PARAMETER, EVENTBRIDGE_BASE_PATH, eventbridgePaths } from './eventbridge-paths';
import { pipeRoutes } from './pipes/pipe-routes';
import { schedulerRoutes } from './scheduler/scheduler-routes';

const EventBusListPage = lazy(async () => ({
  default: (await import('./buses/EventBusListPage')).EventBusListPage,
}));
const CreateEventBusPage = lazy(async () => ({
  default: (await import('./buses/CreateEventBusPage')).CreateEventBusPage,
}));
const EventBusDetailPage = lazy(async () => ({
  default: (await import('./buses/EventBusDetailPage')).EventBusDetailPage,
}));
const SendEventsPage = lazy(async () => ({
  default: (await import('./send-events/SendEventsPage')).SendEventsPage,
}));
const RuleListPage = lazy(async () => ({
  default: (await import('./rules/RuleListPage')).RuleListPage,
}));
const RuleDetailPage = lazy(async () => ({
  default: (await import('./rules/RuleDetailPage')).RuleDetailPage,
}));
const CreateRulePage = lazy(async () => ({
  default: (await import('./rule-wizard/CreateRulePage')).CreateRulePage,
}));
const EditRulePage = lazy(async () => ({
  default: (await import('./rule-wizard/EditRulePage')).EditRulePage,
}));

const EVENT_BUSES_BREADCRUMB: Breadcrumb = {
  text: 'Event buses',
  href: eventbridgePaths.eventBuses,
};

function rulesBreadcrumb(eventBusName: string | undefined): Breadcrumb {
  return { text: 'Rules', href: eventbridgePaths.rulesOf(eventBusName) };
}

function ruleBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const eventBusName = params.bus ?? '';
  const ruleName = params.rule ?? '';
  return [
    rulesBreadcrumb(eventBusName),
    { text: ruleName, href: eventbridgePaths.rule(eventBusName, ruleName) },
  ];
}

export const eventbridgeService: ServiceDefinition = {
  id: 'eventbridge',
  name: 'EventBridge',
  fullName: 'Amazon EventBridge',
  documentTitleName: 'Amazon EventBridge',
  description: 'Serverless service for building event-driven applications.',
  category: 'Application Integration',
  icon: SERVICE_ICONS.eventbridge,
  basePath: EVENTBRIDGE_BASE_PATH,
  homePath: eventbridgePaths.eventBuses,
  navItems: [
    { type: 'divider' },
    {
      type: 'section',
      text: 'Buses',
      defaultExpanded: true,
      items: [
        { type: 'link', text: 'Event buses', href: eventbridgePaths.eventBuses },
        { type: 'link', text: 'Rules', href: eventbridgePaths.rules },
      ],
    },
    {
      type: 'section',
      text: 'Pipes',
      defaultExpanded: true,
      items: [{ type: 'link', text: 'Pipes', href: eventbridgePaths.pipes }],
    },
    {
      type: 'section',
      text: 'Scheduler',
      defaultExpanded: true,
      items: [
        { type: 'link', text: 'Schedules', href: eventbridgePaths.schedules },
        { type: 'link', text: 'Schedule groups', href: eventbridgePaths.scheduleGroups },
      ],
    },
  ],
  // The fixed paths come before the :bus and :rule patterns that would also match them
  routes: [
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
      breadcrumbs: (params) => [
        EVENT_BUSES_BREADCRUMB,
        { text: params.bus ?? '', href: eventbridgePaths.eventBus(params.bus ?? '') },
      ],
    },
    {
      path: eventbridgePaths.rules,
      component: RuleListPage,
      pageTitle: () => 'Rules',
      breadcrumbs: (_params, searchParams) => [
        rulesBreadcrumb(searchParams.get(BUS_QUERY_PARAMETER) ?? undefined),
      ],
    },
    {
      path: eventbridgePaths.createRulePattern,
      component: CreateRulePage,
      pageTitle: () => 'Create rule',
      breadcrumbs: (_params, searchParams) => {
        const eventBusName = searchParams.get(BUS_QUERY_PARAMETER) ?? undefined;
        return [
          rulesBreadcrumb(eventBusName),
          { text: 'Create rule', href: eventbridgePaths.createRule(eventBusName) },
        ];
      },
      closesNavigation: true,
    },
    {
      path: eventbridgePaths.rulePattern,
      component: RuleDetailPage,
      pageTitle: () => 'Rule details',
      breadcrumbs: ruleBreadcrumbs,
    },
    {
      path: eventbridgePaths.editRulePattern,
      component: EditRulePage,
      pageTitle: () => 'Edit rule',
      breadcrumbs: (params) => [
        ...ruleBreadcrumbs(params),
        {
          text: 'Edit rule',
          href: eventbridgePaths.editRule(params.bus ?? '', params.rule ?? ''),
        },
      ],
      closesNavigation: true,
    },
    ...pipeRoutes,
    ...schedulerRoutes,
  ],
};
