import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import {
  LIST_TAB_TITLES,
  PARAMETER_TAB_TITLES,
  readListTab,
  readParameterTab,
  SSM_BASE_PATH,
  ssmPaths,
} from './ssm-paths';

const ParameterStorePage = lazy(async () => ({
  default: (await import('./list/ParameterStorePage')).ParameterStorePage,
}));
const CreateParameterPage = lazy(async () => ({
  default: (await import('./form/CreateParameterPage')).CreateParameterPage,
}));
const EditParameterPage = lazy(async () => ({
  default: (await import('./form/EditParameterPage')).EditParameterPage,
}));
const ParameterPage = lazy(async () => ({
  default: (await import('./parameter/ParameterPage')).ParameterPage,
}));
const ManageSettingsPage = lazy(async () => ({
  default: (await import('./settings/ManageSettingsPage')).ManageSettingsPage,
}));

const PARAMETER_STORE = 'Parameter Store';
const CREATE_TITLE = 'Create parameter';
const EDIT_TITLE = 'Edit parameter';
const MANAGE_SETTINGS_TITLE = 'Manage settings';
const LIST_BREADCRUMB: Breadcrumb = { text: PARAMETER_STORE, href: ssmPaths.parameters };

function parameterName(params: RouteParams): string {
  return params.name ?? '';
}

function parameterBreadcrumbs(params: RouteParams, page: Breadcrumb): Breadcrumb[] {
  const name = parameterName(params);
  return [LIST_BREADCRUMB, { text: name, href: ssmPaths.parameter(name) }, page];
}

export const ssmService: ServiceDefinition = {
  id: 'ssm',
  name: PARAMETER_STORE,
  // The only part of Systems Manager that Playground has
  fullName: 'AWS Systems Manager',
  // The saved console pages read "<page> - AWS Systems Manager - Parameter Store"
  documentTitleName: `AWS Systems Manager - ${PARAMETER_STORE}`,
  description: 'Store configuration values and encrypted parameters in a hierarchy',
  category: 'Management & Governance',
  icon: SERVICE_ICONS.ssm,
  basePath: SSM_BASE_PATH,
  homePath: ssmPaths.parameters,
  navItems: [{ type: 'link', text: PARAMETER_STORE, href: ssmPaths.parameters }],
  routes: [
    {
      path: ssmPaths.parameters,
      component: ParameterStorePage,
      pageTitle: (_params, searchParams) => LIST_TAB_TITLES[readListTab(searchParams)],
      breadcrumbs: () => [LIST_BREADCRUMB],
    },
    {
      path: ssmPaths.createParameter,
      component: CreateParameterPage,
      pageTitle: () => CREATE_TITLE,
      breadcrumbs: () => [LIST_BREADCRUMB, { text: CREATE_TITLE, href: ssmPaths.createParameter }],
      closesNavigation: true,
    },
    {
      path: ssmPaths.manageSettings,
      component: ManageSettingsPage,
      pageTitle: () => MANAGE_SETTINGS_TITLE,
      breadcrumbs: () => [
        LIST_BREADCRUMB,
        { text: MANAGE_SETTINGS_TITLE, href: ssmPaths.manageSettings },
      ],
      closesNavigation: true,
    },
    {
      // Before the tabs, whose pattern it also matches
      path: ssmPaths.editParameterPattern,
      component: EditParameterPage,
      pageTitle: (params) => `${EDIT_TITLE}: ${parameterName(params)}`,
      breadcrumbs: (params) =>
        parameterBreadcrumbs(params, {
          text: EDIT_TITLE,
          href: ssmPaths.editParameter(parameterName(params)),
        }),
      closesNavigation: true,
    },
    {
      path: ssmPaths.parameterPattern,
      component: ParameterPage,
      innerParams: ['tab'],
      pageTitle: (params) => {
        const tab = readParameterTab(params.tab);
        const title = PARAMETER_TAB_TITLES[tab];
        return tab === 'overview' ? title : `${title}: ${parameterName(params)}`;
      },
      breadcrumbs: (params) => {
        const tab = readParameterTab(params.tab);
        return parameterBreadcrumbs(params, {
          text: PARAMETER_TAB_TITLES[tab],
          href: ssmPaths.parameter(parameterName(params), tab),
        });
      },
    },
  ],
};
