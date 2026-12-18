import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { eventbridgePaths } from '../eventbridge-paths';

const SchedulesTable = lazy(async () => ({
  default: (await import('./SchedulesTable')).SchedulesTable,
}));
const CreateSchedulePage = lazy(async () => ({
  default: (await import('./CreateSchedulePage')).CreateSchedulePage,
}));
const SchedulePage = lazy(async () => ({
  default: (await import('./SchedulePage')).SchedulePage,
}));
const EditSchedulePage = lazy(async () => ({
  default: (await import('./EditSchedulePage')).EditSchedulePage,
}));
const ScheduleGroupsPage = lazy(async () => ({
  default: (await import('./ScheduleGroupsPage')).ScheduleGroupsPage,
}));
const CreateScheduleGroupPage = lazy(async () => ({
  default: (await import('./CreateScheduleGroupPage')).CreateScheduleGroupPage,
}));
const ScheduleGroupPage = lazy(async () => ({
  default: (await import('./ScheduleGroupPage')).ScheduleGroupPage,
}));

const SCHEDULES_BREADCRUMB: Breadcrumb = { text: 'Schedules', href: eventbridgePaths.schedules };
const GROUPS_BREADCRUMB: Breadcrumb = {
  text: 'Schedule groups',
  href: eventbridgePaths.scheduleGroups,
};

function scheduleBreadcrumbs({ group = '', name = '' }: RouteParams): Breadcrumb[] {
  return [SCHEDULES_BREADCRUMB, { text: name, href: eventbridgePaths.schedule(group, name) }];
}

export const schedulerRoutes: ServiceRoute[] = [
  {
    path: eventbridgePaths.schedules,
    component: SchedulesTable,
    pageTitle: () => 'Schedules',
    breadcrumbs: () => [SCHEDULES_BREADCRUMB],
  },
  {
    path: eventbridgePaths.createSchedule,
    component: CreateSchedulePage,
    pageTitle: () => 'Create schedule',
    breadcrumbs: () => [
      SCHEDULES_BREADCRUMB,
      { text: 'Create schedule', href: eventbridgePaths.createSchedule },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.schedulePattern,
    component: SchedulePage,
    pageTitle: () => 'Schedule details',
    breadcrumbs: scheduleBreadcrumbs,
  },
  {
    path: eventbridgePaths.editSchedulePattern,
    component: EditSchedulePage,
    pageTitle: () => 'Edit schedule',
    breadcrumbs: (params) => [
      ...scheduleBreadcrumbs(params),
      {
        text: 'Edit schedule',
        href: eventbridgePaths.editSchedule(params.group ?? '', params.name ?? ''),
      },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.scheduleGroups,
    component: ScheduleGroupsPage,
    pageTitle: () => 'Schedule groups',
    breadcrumbs: () => [GROUPS_BREADCRUMB],
  },
  {
    path: eventbridgePaths.createScheduleGroup,
    component: CreateScheduleGroupPage,
    pageTitle: () => 'Create schedule group',
    breadcrumbs: () => [
      GROUPS_BREADCRUMB,
      { text: 'Create schedule group', href: eventbridgePaths.createScheduleGroup },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.scheduleGroupPattern,
    component: ScheduleGroupPage,
    pageTitle: () => 'Schedule group details',
    breadcrumbs: ({ name = '' }) => [
      GROUPS_BREADCRUMB,
      { text: name, href: eventbridgePaths.scheduleGroup(name) },
    ],
  },
];
