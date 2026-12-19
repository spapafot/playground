import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { cloudwatchPaths } from '../cloudwatch-paths';
import { alarmPaths } from './alarm-paths';

const AlarmListPage = lazy(async () => ({
  default: (await import('./AlarmListPage')).AlarmListPage,
}));
const CreateAlarmPage = lazy(async () => ({
  default: (await import('./create-alarm/CreateAlarmPage')).CreateAlarmPage,
}));
const CreateCompositeAlarmPage = lazy(async () => ({
  default: (await import('./composite/CompositeAlarmForm')).CreateCompositeAlarmPage,
}));
const AlarmDetailPage = lazy(async () => ({
  default: (await import('./AlarmDetailPage')).AlarmDetailPage,
}));
const EditAlarmPage = lazy(async () => ({
  default: (await import('./EditAlarmPage')).EditAlarmPage,
}));
const CreateMuteRulePage = lazy(async () => ({
  default: (await import('./mute-rules/CreateMuteRulePage')).CreateMuteRulePage,
}));
const EditMuteRulePage = lazy(async () => ({
  default: (await import('./mute-rules/EditMuteRulePage')).EditMuteRulePage,
}));
const MuteRuleDetailPage = lazy(async () => ({
  default: (await import('./mute-rules/MuteRuleDetailPage')).MuteRuleDetailPage,
}));

const ALARMS_BREADCRUMB: Breadcrumb = { text: 'Alarms', href: cloudwatchPaths.alarms };
const MUTE_RULES_BREADCRUMB: Breadcrumb = { text: 'Mute rules', href: alarmPaths.muteRules };

function alarmName(params: RouteParams): string {
  return params.alarm ?? '';
}

function muteRuleName(params: RouteParams): string {
  return params.rule ?? '';
}

function alarmBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    ALARMS_BREADCRUMB,
    { text: alarmName(params), href: cloudwatchPaths.alarm(alarmName(params)) },
  ];
}

/** Alarms, composite alarms and mute rules. Static segments come before ":alarm". */
export const ALARM_ROUTES: ServiceRoute[] = [
  {
    path: cloudwatchPaths.alarms,
    component: AlarmListPage,
    pageTitle: () => 'Alarms',
    breadcrumbs: () => [ALARMS_BREADCRUMB],
  },
  {
    path: cloudwatchPaths.createAlarm,
    component: CreateAlarmPage,
    pageTitle: () => 'Create alarm | Alarms',
    breadcrumbs: () => [
      ALARMS_BREADCRUMB,
      { text: 'Create alarm', href: cloudwatchPaths.createAlarm },
    ],
    closesNavigation: true,
  },
  {
    path: alarmPaths.createCompositeAlarm,
    component: CreateCompositeAlarmPage,
    pageTitle: () => 'Create composite alarm | Alarms',
    breadcrumbs: () => [
      ALARMS_BREADCRUMB,
      { text: 'Create composite alarm', href: alarmPaths.createCompositeAlarm },
    ],
    closesNavigation: true,
  },
  {
    path: cloudwatchPaths.alarmPattern,
    component: AlarmDetailPage,
    pageTitle: (params) => `${alarmName(params)} | Alarms`,
    breadcrumbs: alarmBreadcrumbs,
  },
  {
    path: alarmPaths.editAlarmPattern,
    component: EditAlarmPage,
    pageTitle: (params) => `Edit ${alarmName(params)} | Alarms`,
    breadcrumbs: (params) => [
      ...alarmBreadcrumbs(params),
      { text: 'Edit', href: alarmPaths.editAlarm(alarmName(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: alarmPaths.createMuteRule,
    component: CreateMuteRulePage,
    pageTitle: () => 'Create mute rule | Alarms',
    breadcrumbs: () => [
      ALARMS_BREADCRUMB,
      MUTE_RULES_BREADCRUMB,
      { text: 'Create mute rule', href: alarmPaths.createMuteRule },
    ],
    closesNavigation: true,
  },
  {
    path: alarmPaths.muteRulePattern,
    component: MuteRuleDetailPage,
    pageTitle: (params) => `${muteRuleName(params)} | Mute rules`,
    breadcrumbs: (params) => [
      ALARMS_BREADCRUMB,
      MUTE_RULES_BREADCRUMB,
      { text: muteRuleName(params), href: alarmPaths.muteRule(muteRuleName(params)) },
    ],
  },
  {
    path: alarmPaths.editMuteRulePattern,
    component: EditMuteRulePage,
    pageTitle: (params) => `Edit ${muteRuleName(params)} | Mute rules`,
    breadcrumbs: (params) => [
      ALARMS_BREADCRUMB,
      MUTE_RULES_BREADCRUMB,
      { text: muteRuleName(params), href: alarmPaths.muteRule(muteRuleName(params)) },
      { text: 'Edit', href: alarmPaths.editMuteRule(muteRuleName(params)) },
    ],
    closesNavigation: true,
  },
];
