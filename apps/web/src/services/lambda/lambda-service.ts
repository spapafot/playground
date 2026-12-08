import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition, ServiceRoute } from '../types';
import { LAMBDA_BASE_PATH, lambdaPaths } from './lambda-paths';

const FunctionListPage = lazy(async () => ({
  default: (await import('./functions/FunctionListPage')).FunctionListPage,
}));
const CreateFunctionPage = lazy(async () => ({
  default: (await import('./create-function/CreateFunctionPage')).CreateFunctionPage,
}));
const FunctionDetailPage = lazy(async () => ({
  default: (await import('./function-detail/FunctionDetailPage')).FunctionDetailPage,
}));
const EditBasicSettingsPage = lazy(async () => ({
  default: (await import('./configuration/EditBasicSettingsPage')).EditBasicSettingsPage,
}));
const EditEnvironmentVariablesPage = lazy(async () => ({
  default: (await import('./configuration/EditEnvironmentVariablesPage'))
    .EditEnvironmentVariablesPage,
}));
const EditFunctionUrlPage = lazy(async () => ({
  default: (await import('./configuration/EditFunctionUrlPage')).EditFunctionUrlPage,
}));
const AddTriggerPage = lazy(async () => ({
  default: (await import('./configuration/AddTriggerPage')).AddTriggerPage,
}));
const AddPermissionsPage = lazy(async () => ({
  default: (await import('./configuration/PermissionStatementPages')).AddPermissionsPage,
}));
const EditPermissionsPage = lazy(async () => ({
  default: (await import('./configuration/PermissionStatementPages')).EditPermissionsPage,
}));
const EditRuntimeSettingsPage = lazy(async () => ({
  default: (await import('./code/EditRuntimeSettingsPage')).EditRuntimeSettingsPage,
}));
const CreateAliasPage = lazy(async () => ({
  default: (await import('./aliases/CreateAliasPage')).CreateAliasPage,
}));
const EditAliasPage = lazy(async () => ({
  default: (await import('./aliases/EditAliasPage')).EditAliasPage,
}));
const AliasDetailPage = lazy(async () => ({
  default: (await import('./aliases/AliasDetailPage')).AliasDetailPage,
}));

// The console now calls Lambda functions "Event Functions" in its list, nav and titles
const FUNCTIONS_TITLE = 'Event Functions';
const FUNCTIONS_BREADCRUMB: Breadcrumb = { text: FUNCTIONS_TITLE, href: lambdaPaths.functions };

function functionName(params: RouteParams): string {
  return params.name ?? '';
}

function functionBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = functionName(params);
  return [FUNCTIONS_BREADCRUMB, { text: name, href: lambdaPaths.function(name) }];
}

/** A page under a function, such as "Edit basic settings". */
function functionSubpage(
  title: string,
  href: (functionName: string) => string,
): Pick<ServiceRoute, 'pageTitle' | 'breadcrumbs'> {
  return {
    pageTitle: (params) => `${title} | ${functionName(params)} | ${FUNCTIONS_TITLE}`,
    breadcrumbs: (params) => [
      ...functionBreadcrumbs(params),
      { text: title, href: href(functionName(params)) },
    ],
  };
}

function aliasBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const name = functionName(params);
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
  navItems: [{ type: 'link', text: FUNCTIONS_TITLE, href: lambdaPaths.functions }],
  routes: [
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
      pageTitle: (params) => `${functionName(params)} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: functionBreadcrumbs,
      closesNavigation: true,
    },
    {
      path: lambdaPaths.editBasicSettingsPattern,
      component: EditBasicSettingsPage,
      ...functionSubpage('Edit basic settings', lambdaPaths.editBasicSettings),
      closesNavigation: true,
    },
    {
      path: lambdaPaths.editEnvironmentVariablesPattern,
      component: EditEnvironmentVariablesPage,
      ...functionSubpage('Edit environment variables', lambdaPaths.editEnvironmentVariables),
      closesNavigation: true,
    },
    {
      path: lambdaPaths.editRuntimeSettingsPattern,
      component: EditRuntimeSettingsPage,
      ...functionSubpage('Edit runtime settings', lambdaPaths.editRuntimeSettings),
      closesNavigation: true,
    },
    {
      path: lambdaPaths.editFunctionUrlPattern,
      component: EditFunctionUrlPage,
      ...functionSubpage('Configure Function URL', lambdaPaths.editFunctionUrl),
      closesNavigation: true,
    },
    {
      path: lambdaPaths.addTriggerPattern,
      component: AddTriggerPage,
      pageTitle: (params) => `Add trigger | ${functionName(params)} | ${FUNCTIONS_TITLE}`,
      // The console shows only "Lambda > Add triggers" here, without the function
      breadcrumbs: (params) => [
        { text: 'Add triggers', href: lambdaPaths.addTrigger(functionName(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: lambdaPaths.addPermissionsPattern,
      component: AddPermissionsPage,
      ...functionSubpage('Add permissions', lambdaPaths.addPermissions),
      closesNavigation: true,
    },
    {
      path: lambdaPaths.editPermissionsPattern,
      component: EditPermissionsPage,
      pageTitle: (params) => `Edit permissions | ${functionName(params)} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: (params) => [
        ...functionBreadcrumbs(params),
        {
          text: 'Edit permissions',
          href: lambdaPaths.editPermissions(functionName(params), params.sid ?? ''),
        },
      ],
      closesNavigation: true,
    },
    {
      path: lambdaPaths.createAliasPattern,
      component: CreateAliasPage,
      ...functionSubpage('Create alias', lambdaPaths.createAlias),
      closesNavigation: true,
    },
    {
      path: lambdaPaths.aliasPattern,
      component: AliasDetailPage,
      pageTitle: (params) => `${functionName(params)}:${params.alias ?? ''} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: aliasBreadcrumbs,
      closesNavigation: true,
    },
    {
      path: lambdaPaths.editAliasPattern,
      component: EditAliasPage,
      pageTitle: (params) =>
        `Edit alias | ${functionName(params)}:${params.alias ?? ''} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: (params) => [
        ...aliasBreadcrumbs(params),
        {
          text: 'Edit alias',
          href: lambdaPaths.editAlias(functionName(params), params.alias ?? ''),
        },
      ],
      closesNavigation: true,
    },
    {
      path: lambdaPaths.versionPattern,
      component: FunctionDetailPage,
      pageTitle: (params) => `${functionName(params)}:${params.version ?? ''} | ${FUNCTIONS_TITLE}`,
      breadcrumbs: (params) => [
        ...functionBreadcrumbs(params),
        {
          text: `Version ${params.version ?? ''}`,
          href: lambdaPaths.version(functionName(params), params.version ?? ''),
        },
      ],
      closesNavigation: true,
    },
  ],
};
