import Badge from '@cloudscape-design/components/badge';
import { createElement, lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import { stepFunctionsPaths } from '../stepfunctions/stepfunctions-paths';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import {
  functionBreadcrumbs,
  executionNameOf,
  functionNameOf,
  qualifierBreadcrumbs,
  FUNCTIONS_BREADCRUMB,
  FUNCTIONS_TITLE,
  versionBreadcrumb,
} from './function-breadcrumbs';
import { FUNCTION_FORM_ROUTES } from './function-form-routes';
import { LAMBDA_BASE_PATH, lambdaPaths } from './lambda-paths';
import { RESOURCE_ROUTES } from './resource-routes';
import { MICROVM_ROUTES } from './microvms/microvm-routes';
import { WEB_FUNCTION_ROUTES } from './web-functions/web-function-routes';

const DashboardPage = lazy(async () => ({
  default: (await import('./dashboard/DashboardPage')).DashboardPage,
}));
const FunctionListPage = lazy(async () => ({
  default: (await import('./functions/FunctionListPage')).FunctionListPage,
}));
const CreateFunctionPage = lazy(async () => ({
  default: (await import('./create-function/CreateFunctionPage')).CreateFunctionPage,
}));
const FunctionDetailPage = lazy(async () => ({
  default: (await import('./function-detail/FunctionDetailPage')).FunctionDetailPage,
}));
const EditTriggerPage = lazy(async () => ({
  default: (await import('./triggers/EditTriggerPages')).EditTriggerPage,
}));
const AddTriggerPage = lazy(async () => ({
  default: (await import('./triggers/AddTriggerPage')).AddTriggerPage,
}));
const EditPermissionsPage = lazy(async () => ({
  default: (await import('./configuration/PermissionStatementPages')).EditPermissionsPage,
}));
const EditAliasPage = lazy(async () => ({
  default: (await import('./aliases/EditAliasPage')).EditAliasPage,
}));
const DurableExecutionPage = lazy(async () => ({
  default: (await import('./durable-executions/DurableExecutionPage')).DurableExecutionPage,
}));
const AliasDetailPage = lazy(async () => ({
  default: (await import('./aliases/AliasDetailPage')).AliasDetailPage,
}));

function aliasBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = functionNameOf(params);
  const aliasName = params.alias ?? '';
  return [
    ...functionBreadcrumbs(params),
    { text: aliasName, href: lambdaPaths.alias(name, aliasName) },
  ];
}

export const lambdaService: ServiceDefinition = {
  id: 'lambda',
  name: 'Lambda',
  fullName: 'Lambda',
  documentTitleName: 'Lambda',
  description: 'Run code without thinking about servers',
  category: 'Compute',
  icon: SERVICE_ICONS.lambda,
  basePath: LAMBDA_BASE_PATH,
  homePath: lambdaPaths.functions,
  navItems: [
    { type: 'link', text: 'Dashboard', href: lambdaPaths.dashboard },
    { type: 'link', text: 'Applications', href: lambdaPaths.applications },
    { type: 'divider' },
    { type: 'link', text: FUNCTIONS_TITLE, href: lambdaPaths.functions },
    {
      type: 'link',
      text: 'Web Functions',
      href: lambdaPaths.webFunctions,
      info: createElement(Badge, { color: 'green' }, 'New'),
    },
    {
      type: 'section',
      text: 'Event Function resources',
      items: [
        { type: 'link', text: 'Capacity providers', href: lambdaPaths.capacityProviders },
        {
          type: 'link',
          text: 'Code signing configurations',
          href: lambdaPaths.codeSigningConfigs,
        },
        { type: 'link', text: 'Event source mappings', href: lambdaPaths.eventSourceMappings },
        { type: 'link', text: 'Layers', href: lambdaPaths.layers },
      ],
    },
    { type: 'divider' },
    {
      type: 'section',
      text: 'MicroVMs',
      items: [
        {
          type: 'link',
          text: 'MicroVM Images',
          href: lambdaPaths.microvmImages,
          info: createElement(Badge, { color: 'green' }, 'New'),
        },
        { type: 'link', text: 'MicroVMs', href: lambdaPaths.microvms },
      ],
    },
    { type: 'divider' },
    { type: 'link', text: 'Network connectors', href: lambdaPaths.networkConnectors },
    { type: 'divider' },
    {
      type: 'section',
      text: 'Related AWS resources',
      items: [
        {
          type: 'link',
          text: 'Step Functions state machines',
          href: stepFunctionsPaths.stateMachines,
        },
      ],
    },
    { type: 'divider' },
    { type: 'link', text: 'Search functions by name', href: lambdaPaths.searchFunctions },
  ],
  routes: [
    {
      path: lambdaPaths.dashboard,
      component: DashboardPage,
      pageTitle: () => 'Dashboard',
      breadcrumbs: () => [{ text: 'Dashboard', href: lambdaPaths.dashboard }],
    },
    {
      path: lambdaPaths.functions,
      component: FunctionListPage,
      pageTitle: () => FUNCTIONS_TITLE,
      breadcrumbs: () => [FUNCTIONS_BREADCRUMB],
    },
    {
      path: lambdaPaths.createFunction,
      component: CreateFunctionPage,
      pageTitle: () => `Create function | ${FUNCTIONS_TITLE}`,
      breadcrumbs: () => [
        FUNCTIONS_BREADCRUMB,
        { text: 'Create function', href: lambdaPaths.createFunction },
      ],
      closesNavigation: true,
    },
    {
      path: lambdaPaths.functionPattern,
      component: FunctionDetailPage,
      pageTitle: (params) => `${functionNameOf(params)} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: functionBreadcrumbs,
      closesNavigation: true,
    },
    ...RESOURCE_ROUTES,
    ...WEB_FUNCTION_ROUTES,
    ...MICROVM_ROUTES,
    ...FUNCTION_FORM_ROUTES,
    {
      path: lambdaPaths.addTriggerPattern,
      component: AddTriggerPage,
      pageTitle: (params) => `Add trigger | ${functionNameOf(params)} | ${FUNCTIONS_TITLE}`,
      // The console shows only "Lambda > Add triggers" here, without the function. A trigger of a
      // version needs the way back to it, so that form leads through the function and version.
      breadcrumbs: (params, searchParams) => {
        const name = functionNameOf(params);
        const version = qualifierBreadcrumbs(name, searchParams);
        return [
          ...(version.length > 0 ? [...functionBreadcrumbs(params), ...version] : []),
          { text: 'Add triggers', href: lambdaPaths.addTrigger(name) },
        ];
      },
      closesNavigation: true,
    },
    {
      path: lambdaPaths.editTriggerPattern,
      component: EditTriggerPage,
      pageTitle: (params) => `Edit trigger | ${functionNameOf(params)} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: (params, searchParams) => [
        ...functionBreadcrumbs(params),
        ...qualifierBreadcrumbs(functionNameOf(params), searchParams),
        {
          text: 'Edit trigger',
          href: lambdaPaths.editTrigger(functionNameOf(params), params.uuid ?? ''),
        },
      ],
      closesNavigation: true,
    },
    {
      path: lambdaPaths.editPermissionsPattern,
      component: EditPermissionsPage,
      pageTitle: (params) => `Edit permissions | ${functionNameOf(params)} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: (params, searchParams) => [
        ...functionBreadcrumbs(params),
        ...qualifierBreadcrumbs(functionNameOf(params), searchParams),
        {
          text: 'Edit permissions',
          href: lambdaPaths.editPermissions(functionNameOf(params), params.sid ?? ''),
        },
      ],
      closesNavigation: true,
    },
    {
      path: lambdaPaths.aliasPattern,
      component: AliasDetailPage,
      pageTitle: (params) => `${functionNameOf(params)}:${params.alias ?? ''} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: aliasBreadcrumbs,
      closesNavigation: true,
    },
    {
      path: lambdaPaths.editAliasPattern,
      component: EditAliasPage,
      pageTitle: (params) =>
        `Edit alias | ${functionNameOf(params)}:${params.alias ?? ''} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: (params) => [
        ...aliasBreadcrumbs(params),
        {
          text: 'Edit alias',
          href: lambdaPaths.editAlias(functionNameOf(params), params.alias ?? ''),
        },
      ],
      closesNavigation: true,
    },
    {
      path: lambdaPaths.versionPattern,
      component: FunctionDetailPage,
      pageTitle: (params) =>
        `${functionNameOf(params)}:${params.version ?? ''} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: (params) => [
        ...functionBreadcrumbs(params),
        versionBreadcrumb(functionNameOf(params), params.version ?? ''),
      ],
      closesNavigation: true,
    },
    {
      path: lambdaPaths.durableExecutionPattern,
      component: DurableExecutionPage,
      pageTitle: (params) =>
        `${executionNameOf(params)} | ${functionNameOf(params)} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: (params) => [
        ...functionBreadcrumbs(params),
        {
          text: 'Durable executions',
          href: lambdaPaths.function(functionNameOf(params), 'durableExecutions'),
        },
        {
          text: executionNameOf(params),
          href: lambdaPaths.durableExecution(functionNameOf(params), params.executionArn ?? ''),
        },
      ],
      closesNavigation: true,
    },
  ],
};
