import { lazy } from 'react';

import type { ServiceRoute } from '../types';
import { functionFormRoute } from './function-breadcrumbs';
import { lambdaPaths } from './lambda-paths';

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
const EditRuntimeSettingsPage = lazy(async () => ({
  default: (await import('./code/EditRuntimeSettingsPage')).EditRuntimeSettingsPage,
}));
const AddPermissionsPage = lazy(async () => ({
  default: (await import('./configuration/PermissionStatementPages')).AddPermissionsPage,
}));
const CreateAliasPage = lazy(async () => ({
  default: (await import('./aliases/CreateAliasPage')).CreateAliasPage,
}));
const EditConcurrencyPage = lazy(async () => ({
  default: (await import('./concurrency/EditConcurrencyPages')).EditConcurrencyPage,
}));
const EditProvisionedConcurrencyPage = lazy(async () => ({
  default: (await import('./concurrency/EditConcurrencyPages')).EditProvisionedConcurrencyPage,
}));
const EditRecursiveLoopPage = lazy(async () => ({
  default: (await import('./concurrency/EditConcurrencyPages')).EditRecursiveLoopPage,
}));
const EditAsyncInvocationPage = lazy(async () => ({
  default: (await import('./async-invocation/EditAsyncInvocationPage')).EditAsyncInvocationPage,
}));
const AddDestinationPage = lazy(async () => ({
  default: (await import('./async-invocation/AddDestinationPage')).AddDestinationPage,
}));
const EditVpcPage = lazy(async () => ({
  default: (await import('./settings/EditVpcPage')).EditVpcPage,
}));
const EditFileSystemPage = lazy(async () => ({
  default: (await import('./settings/EditFileSystemPage')).EditFileSystemPage,
}));
const EditLoggingPage = lazy(async () => ({
  default: (await import('./settings/EditMonitoringPages')).EditLoggingPage,
}));
const EditMonitoringToolsPage = lazy(async () => ({
  default: (await import('./settings/EditMonitoringPages')).EditMonitoringToolsPage,
}));
const ManageTagsPage = lazy(async () => ({
  default: (await import('./settings/ManageTagsPage')).ManageTagsPage,
}));
const ConnectDatabasePage = lazy(async () => ({
  default: (await import('./rds-databases/ConnectDatabasePage')).ConnectDatabasePage,
}));
const EditFunctionCodeSigningPage = lazy(async () => ({
  default: (await import('./code-signing/EditFunctionCodeSigningPage')).EditFunctionCodeSigningPage,
}));
const AddLayerPage = lazy(async () => ({
  default: (await import('./layers/EditFunctionLayersPages')).AddLayerPage,
}));
const EditLayersPage = lazy(async () => ({
  default: (await import('./layers/EditFunctionLayersPages')).EditLayersPage,
}));
const EditRuntimeManagementPage = lazy(async () => ({
  default: (await import('./code/EditRuntimeManagementPage')).EditRuntimeManagementPage,
}));

/** The form pages that change one function, each with the same breadcrumbs and title shape. */
export const FUNCTION_FORM_ROUTES: ServiceRoute[] = [
  functionFormRoute(
    lambdaPaths.editBasicSettingsPattern,
    EditBasicSettingsPage,
    'Edit basic settings',
    lambdaPaths.editBasicSettings,
  ),
  functionFormRoute(
    lambdaPaths.editEnvironmentVariablesPattern,
    EditEnvironmentVariablesPage,
    'Edit environment variables',
    lambdaPaths.editEnvironmentVariables,
  ),
  functionFormRoute(
    lambdaPaths.editRuntimeSettingsPattern,
    EditRuntimeSettingsPage,
    'Edit runtime settings',
    lambdaPaths.editRuntimeSettings,
  ),
  functionFormRoute(
    lambdaPaths.editFunctionUrlPattern,
    EditFunctionUrlPage,
    'Configure Function URL',
    lambdaPaths.editFunctionUrl,
  ),
  functionFormRoute(
    lambdaPaths.addPermissionsPattern,
    AddPermissionsPage,
    'Add permissions',
    lambdaPaths.addPermissions,
  ),
  functionFormRoute(
    lambdaPaths.createAliasPattern,
    CreateAliasPage,
    'Create alias',
    lambdaPaths.createAlias,
  ),
  functionFormRoute(
    lambdaPaths.editConcurrencyPattern,
    EditConcurrencyPage,
    'Edit concurrency',
    lambdaPaths.editConcurrency,
  ),
  functionFormRoute(
    lambdaPaths.editProvisionedConcurrencyPattern,
    EditProvisionedConcurrencyPage,
    'Configure provisioned concurrency',
    (functionName) => lambdaPaths.editProvisionedConcurrency(functionName),
  ),
  functionFormRoute(
    lambdaPaths.editRecursiveLoopPattern,
    EditRecursiveLoopPage,
    'Edit recursive loop detection',
    lambdaPaths.editRecursiveLoop,
  ),
  functionFormRoute(
    lambdaPaths.editAsyncInvocationPattern,
    EditAsyncInvocationPage,
    'Edit asynchronous configuration',
    lambdaPaths.editAsyncInvocation,
  ),
  functionFormRoute(
    lambdaPaths.addDestinationPattern,
    AddDestinationPage,
    'Add destination',
    lambdaPaths.addDestination,
  ),
  functionFormRoute(lambdaPaths.editVpcPattern, EditVpcPage, 'Edit VPC', lambdaPaths.editVpc),
  functionFormRoute(
    lambdaPaths.editFileSystemPattern,
    EditFileSystemPage,
    'Edit file system',
    lambdaPaths.editFileSystem,
  ),
  functionFormRoute(
    lambdaPaths.editLoggingPattern,
    EditLoggingPage,
    'Edit logging configuration',
    lambdaPaths.editLogging,
  ),
  functionFormRoute(
    lambdaPaths.editMonitoringToolsPattern,
    EditMonitoringToolsPage,
    'Edit monitoring tools',
    lambdaPaths.editMonitoringTools,
  ),
  functionFormRoute(
    lambdaPaths.manageTagsPattern,
    ManageTagsPage,
    'Manage tags',
    lambdaPaths.manageTags,
  ),
  functionFormRoute(
    lambdaPaths.connectDatabasePattern,
    ConnectDatabasePage,
    'Connect to RDS database',
    lambdaPaths.connectDatabase,
  ),
  functionFormRoute(
    lambdaPaths.editCodeSigningPattern,
    EditFunctionCodeSigningPage,
    'Edit code signing',
    lambdaPaths.editCodeSigning,
  ),
  functionFormRoute(lambdaPaths.addLayerPattern, AddLayerPage, 'Add layer', lambdaPaths.addLayer),
  functionFormRoute(
    lambdaPaths.editLayersPattern,
    EditLayersPage,
    'Edit layers',
    lambdaPaths.editLayers,
  ),
  functionFormRoute(
    lambdaPaths.editRuntimeManagementPattern,
    EditRuntimeManagementPage,
    'Edit runtime management configuration',
    lambdaPaths.editRuntimeManagement,
  ),
];
