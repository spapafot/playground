import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { STEP_FUNCTIONS_BASE_PATH, stepFunctionsPaths } from './stepfunctions-paths';

const StateMachinesPage = lazy(async () => ({
  default: (await import('./list/StateMachinesPage')).StateMachinesPage,
}));
const CreateStateMachinePage = lazy(async () => ({
  default: (await import('./editor/CreateStateMachinePage')).CreateStateMachinePage,
}));
const EditStateMachinePage = lazy(async () => ({
  default: (await import('./editor/EditStateMachinePage')).EditStateMachinePage,
}));
const StateMachinePage = lazy(async () => ({
  default: (await import('./details/StateMachinePage')).StateMachinePage,
}));
const VersionPage = lazy(async () => ({
  default: (await import('./versions/VersionPage')).VersionPage,
}));
const AliasPage = lazy(async () => ({
  default: (await import('./aliases/AliasPage')).AliasPage,
}));
const CreateAliasPage = lazy(async () => ({
  default: (await import('./aliases/CreateAliasPage')).CreateAliasPage,
}));
const EditAliasPage = lazy(async () => ({
  default: (await import('./aliases/EditAliasPage')).EditAliasPage,
}));
const ExecutionPage = lazy(async () => ({
  default: (await import('./execution/ExecutionPage')).ExecutionPage,
}));

const STATE_MACHINES_TITLE = 'State machines';
const CREATE_TITLE = 'Create state machine';
const EDIT_TITLE = 'Edit state machine';
const CREATE_ALIAS_TITLE = 'Create alias';
const EDIT_ALIAS_TITLE = 'Edit alias';
const STATE_MACHINES_BREADCRUMB: Breadcrumb = {
  text: STATE_MACHINES_TITLE,
  href: stepFunctionsPaths.stateMachines,
};

function machineName(params: RouteParams): string {
  return params.stateMachineName ?? '';
}

function machineBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = machineName(params);
  return [STATE_MACHINES_BREADCRUMB, { text: name, href: stepFunctionsPaths.stateMachine(name) }];
}

function aliasBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const aliasName = params.aliasName ?? '';
  return [
    ...machineBreadcrumbs(params),
    {
      text: `Alias: ${aliasName}`,
      href: stepFunctionsPaths.alias(machineName(params), aliasName),
    },
  ];
}

export const stepFunctionsService: ServiceDefinition = {
  id: 'stepfunctions',
  name: 'Step Functions',
  fullName: 'Step Functions',
  documentTitleName: 'Step Functions',
  description: 'Coordinate functions, queues and other services in workflows',
  category: 'Application Integration',
  icon: SERVICE_ICONS.stepfunctions,
  basePath: STEP_FUNCTIONS_BASE_PATH,
  homePath: stepFunctionsPaths.stateMachines,
  navItems: [{ type: 'link', text: STATE_MACHINES_TITLE, href: stepFunctionsPaths.stateMachines }],
  routes: [
    {
      path: stepFunctionsPaths.stateMachines,
      component: StateMachinesPage,
      pageTitle: () => STATE_MACHINES_TITLE,
      breadcrumbs: () => [STATE_MACHINES_BREADCRUMB],
    },
    {
      path: stepFunctionsPaths.createStateMachine,
      component: CreateStateMachinePage,
      pageTitle: () => CREATE_TITLE,
      breadcrumbs: () => [
        STATE_MACHINES_BREADCRUMB,
        { text: CREATE_TITLE, href: stepFunctionsPaths.createStateMachine },
      ],
      closesNavigation: true,
    },
    {
      path: stepFunctionsPaths.stateMachinePattern,
      component: StateMachinePage,
      pageTitle: machineName,
      breadcrumbs: (params) => [
        STATE_MACHINES_BREADCRUMB,
        {
          text: `State machine: ${machineName(params)}`,
          href: stepFunctionsPaths.stateMachine(machineName(params)),
        },
      ],
    },
    {
      path: stepFunctionsPaths.editStateMachinePattern,
      component: EditStateMachinePage,
      pageTitle: (params) => `${EDIT_TITLE} ${machineName(params)}`,
      breadcrumbs: (params) => [
        ...machineBreadcrumbs(params),
        { text: EDIT_TITLE, href: stepFunctionsPaths.editStateMachine(machineName(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: stepFunctionsPaths.executionPattern,
      component: ExecutionPage,
      pageTitle: (params) => `Execution: ${params.executionName ?? ''}`,
      breadcrumbs: (params) => [
        ...machineBreadcrumbs(params),
        {
          text: `Execution: ${params.executionName ?? ''}`,
          href: stepFunctionsPaths.execution(machineName(params), params.executionName ?? ''),
        },
      ],
    },
    {
      path: stepFunctionsPaths.versionPattern,
      component: VersionPage,
      pageTitle: (params) => `${machineName(params)} version ${params.version ?? ''}`,
      breadcrumbs: (params) => [
        ...machineBreadcrumbs(params),
        {
          text: `Version: ${params.version ?? ''}`,
          href: stepFunctionsPaths.version(machineName(params), params.version ?? ''),
        },
      ],
    },
    {
      path: stepFunctionsPaths.createAliasPattern,
      component: CreateAliasPage,
      pageTitle: () => CREATE_ALIAS_TITLE,
      breadcrumbs: (params) => [
        ...machineBreadcrumbs(params),
        { text: CREATE_ALIAS_TITLE, href: stepFunctionsPaths.createAlias(machineName(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: stepFunctionsPaths.aliasPattern,
      component: AliasPage,
      pageTitle: (params) => `${machineName(params)} alias ${params.aliasName ?? ''}`,
      breadcrumbs: aliasBreadcrumbs,
    },
    {
      path: stepFunctionsPaths.editAliasPattern,
      component: EditAliasPage,
      pageTitle: () => EDIT_ALIAS_TITLE,
      breadcrumbs: (params) => [
        ...aliasBreadcrumbs(params),
        {
          text: EDIT_ALIAS_TITLE,
          href: stepFunctionsPaths.editAlias(machineName(params), params.aliasName ?? ''),
        },
      ],
      closesNavigation: true,
    },
  ],
};
