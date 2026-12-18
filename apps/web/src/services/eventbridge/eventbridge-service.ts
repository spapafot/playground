import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { archiveRoutes } from './archives/archive-routes';
import { eventBusRoutes } from './buses/event-bus-routes';
import {
  BUS_QUERY_PARAMETER,
  DEFAULT_EVENT_BUS_NAME,
  EVENTBRIDGE_BASE_PATH,
  eventbridgePaths,
} from './eventbridge-paths';
import { integrationRoutes } from './integration/integration-routes';
import { pipeRoutes } from './pipes/pipe-routes';
import { schedulerRoutes } from './scheduler/scheduler-routes';
import { schemaRoutes } from './schema-registry/schema-routes';

const EventBridgeDashboardPage = lazy(async () => ({
  default: (await import('./dashboard/EventBridgeDashboardPage')).EventBridgeDashboardPage,
}));
const SandboxPage = lazy(async () => ({
  default: (await import('./event-pattern/SandboxPage')).SandboxPage,
}));
const RuleListPage = lazy(async () => ({
  default: (await import('./rules/RuleListPage')).RuleListPage,
}));
const ScheduledRulesPage = lazy(async () => ({
  default: (await import('./rules/RuleListPage')).ScheduledRulesPage,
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
    { type: 'link', text: 'Dashboard', href: eventbridgePaths.dashboard },
    { type: 'divider' },
    {
      type: 'section',
      text: 'Buses',
      defaultExpanded: true,
      items: [
        { type: 'link', text: 'Event buses', href: eventbridgePaths.eventBuses },
        {
          type: 'link',
          text: 'Default event bus',
          href: eventbridgePaths.eventBus(DEFAULT_EVENT_BUS_NAME),
        },
        { type: 'link', text: 'Rules', href: eventbridgePaths.rules },
        { type: 'link', text: 'Archives', href: eventbridgePaths.archives },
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
        {
          type: 'link',
          text: 'Scheduled rules (legacy)',
          href: eventbridgePaths.scheduledRules,
        },
      ],
    },
    {
      type: 'section',
      text: 'Integration',
      defaultExpanded: true,
      items: [
        { type: 'link', text: 'API destinations', href: eventbridgePaths.apiDestinations },
        { type: 'link', text: 'Connections', href: eventbridgePaths.connections },
      ],
    },
    {
      type: 'section',
      text: 'Schema registry',
      defaultExpanded: true,
      items: [{ type: 'link', text: 'Schemas', href: eventbridgePaths.schemas() }],
    },
    {
      type: 'section',
      text: 'Developer resources',
      defaultExpanded: true,
      items: [{ type: 'link', text: 'Sandbox', href: eventbridgePaths.sandbox }],
    },
  ],
  // The fixed paths come before the patterns that would also match them
  routes: [
    {
      path: eventbridgePaths.dashboard,
      component: EventBridgeDashboardPage,
      pageTitle: () => 'Dashboard',
      breadcrumbs: () => [{ text: 'Dashboard', href: eventbridgePaths.dashboard }],
    },
    ...eventBusRoutes,
    {
      path: eventbridgePaths.scheduledRules,
      component: ScheduledRulesPage,
      pageTitle: () => 'Scheduled rules',
      breadcrumbs: () => [{ text: 'Scheduled rules', href: eventbridgePaths.scheduledRules }],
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
    ...archiveRoutes,
    ...integrationRoutes,
    ...schemaRoutes,
    {
      path: eventbridgePaths.sandbox,
      component: SandboxPage,
      pageTitle: () => 'Sandbox',
      breadcrumbs: () => [{ text: 'Sandbox', href: eventbridgePaths.sandbox }],
    },
    ...pipeRoutes,
    ...schedulerRoutes,
  ],
};
