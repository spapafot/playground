export const LAMBDA_BASE_PATH = '/lambda';

const FUNCTIONS_PATH = `${LAMBDA_BASE_PATH}/functions`;
export const TAB_SEARCH_PARAM = 'tab';
export const SUBTAB_SEARCH_PARAM = 'subtab';

/** Tab ids as in the console's URL (`?tab=`). */
export type FunctionTabId =
  'code' | 'testing' | 'monitoring' | 'configure' | 'aliases' | 'versions';

/** Configuration sections as in the console's URL (`&subtab=`). */
export type ConfigurationSectionId = 'general' | 'triggers' | 'permissions' | 'url' | 'envVars';

function functionPath(functionName: string): string {
  return `${FUNCTIONS_PATH}/${encodeURIComponent(functionName)}`;
}

function withTab(path: string, tab?: FunctionTabId, section?: ConfigurationSectionId): string {
  if (!tab) return path;
  const search = new URLSearchParams({ [TAB_SEARCH_PARAM]: tab });
  if (section) search.set(SUBTAB_SEARCH_PARAM, section);
  return `${path}?${search.toString()}`;
}

export const lambdaPaths = {
  functions: FUNCTIONS_PATH,
  // "create" cannot be a function route; register the static patterns before the :name ones.
  createFunction: `${FUNCTIONS_PATH}/create`,
  functionPattern: `${FUNCTIONS_PATH}/:name`,
  editBasicSettingsPattern: `${FUNCTIONS_PATH}/:name/edit/basic-settings`,
  editEnvironmentVariablesPattern: `${FUNCTIONS_PATH}/:name/edit/environment-variables`,
  editRuntimeSettingsPattern: `${FUNCTIONS_PATH}/:name/edit/runtime-settings`,
  editFunctionUrlPattern: `${FUNCTIONS_PATH}/:name/edit/function-url`,
  addTriggerPattern: `${FUNCTIONS_PATH}/:name/add/trigger`,
  addPermissionsPattern: `${FUNCTIONS_PATH}/:name/add/permissions`,
  editPermissionsPattern: `${FUNCTIONS_PATH}/:name/edit/permissions/:sid`,
  createAliasPattern: `${FUNCTIONS_PATH}/:name/create/alias`,
  aliasPattern: `${FUNCTIONS_PATH}/:name/aliases/:alias`,
  editAliasPattern: `${FUNCTIONS_PATH}/:name/aliases/:alias/edit`,
  versionPattern: `${FUNCTIONS_PATH}/:name/versions/:version`,

  /** The detail page, optionally on a tab and a Configuration section. */
  function: (functionName: string, tab?: FunctionTabId, section?: ConfigurationSectionId) =>
    withTab(functionPath(functionName), tab, section),
  editBasicSettings: (functionName: string) => `${functionPath(functionName)}/edit/basic-settings`,
  editEnvironmentVariables: (functionName: string) =>
    `${functionPath(functionName)}/edit/environment-variables`,
  editRuntimeSettings: (functionName: string) =>
    `${functionPath(functionName)}/edit/runtime-settings`,
  editFunctionUrl: (functionName: string) => `${functionPath(functionName)}/edit/function-url`,
  addTrigger: (functionName: string) => `${functionPath(functionName)}/add/trigger`,
  addPermissions: (functionName: string) => `${functionPath(functionName)}/add/permissions`,
  editPermissions: (functionName: string, statementId: string) =>
    `${functionPath(functionName)}/edit/permissions/${encodeURIComponent(statementId)}`,
  createAlias: (functionName: string) => `${functionPath(functionName)}/create/alias`,
  alias: (functionName: string, aliasName: string) =>
    `${functionPath(functionName)}/aliases/${encodeURIComponent(aliasName)}`,
  editAlias: (functionName: string, aliasName: string) =>
    `${functionPath(functionName)}/aliases/${encodeURIComponent(aliasName)}/edit`,
  version: (functionName: string, version: string, tab?: FunctionTabId) =>
    withTab(`${functionPath(functionName)}/versions/${encodeURIComponent(version)}`, tab),
};

/** Pages of other services, linked by path only (contracts agreed for Wave 3). */
export const externalPaths = {
  iamRole: (roleName: string) => `/iam/roles/${encodeURIComponent(roleName)}`,
  logGroup: (logGroupName: string) => `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`,
  sqsQueue: (queueName: string) => `/sqs/queues/${encodeURIComponent(queueName)}`,
};
