export const LAMBDA_BASE_PATH = '/lambda';

const FUNCTIONS_PATH = `${LAMBDA_BASE_PATH}/functions`;
const DASHBOARD_PATH = `${LAMBDA_BASE_PATH}/dashboard`;
const LAYERS_PATH = `${LAMBDA_BASE_PATH}/layers`;
const EVENT_SOURCE_MAPPINGS_PATH = `${LAMBDA_BASE_PATH}/event-source-mappings`;
const CAPACITY_PROVIDERS_PATH = `${LAMBDA_BASE_PATH}/capacity-providers`;
const CODE_SIGNING_PATH = `${LAMBDA_BASE_PATH}/code-signing-configurations`;
const NETWORK_CONNECTORS_PATH = `${LAMBDA_BASE_PATH}/network-connectors`;
const WEB_FUNCTIONS_PATH = `${LAMBDA_BASE_PATH}/web-functions`;
const MICROVM_IMAGES_PATH = `${LAMBDA_BASE_PATH}/microvm-images`;
const MICROVMS_PATH = `${LAMBDA_BASE_PATH}/microvms`;
export const TAB_SEARCH_PARAM = 'tab';
/** Opens the functions list with its filter focused, and filled when it has a value. */
export const SEARCH_SEARCH_PARAM = 'search';
export const SUBTAB_SEARCH_PARAM = 'subtab';
/** Preselects a version or an alias on a form. */
export const QUALIFIER_SEARCH_PARAM = 'qualifier';

/** Tab ids as in the console's URL (`?tab=`). */
export type FunctionTabId =
  'code' | 'testing' | 'monitoring' | 'configure' | 'aliases' | 'versions' | 'durableExecutions';

/** The tabs of a MicroVM image page (`?tab=`). */
export type MicrovmImageTabId = 'versions' | 'microvms' | 'tags';
/** Run MicroVM opens with this image chosen. */
export const IMAGE_SEARCH_PARAM = 'image';

/** The tabs of a Web Function page (`?tab=`). */
export type WebFunctionTabId = 'endpoints' | 'revisions' | 'permissions' | 'tags';

/** Configuration sections as in the console's URL (`&subtab=`). */
export type ConfigurationSectionId =
  | 'general'
  | 'triggers'
  | 'permissions'
  | 'destinations'
  | 'url'
  | 'envVars'
  | 'tags'
  | 'vpc'
  | 'rdsDatabases'
  | 'monitoringTools'
  | 'concurrency'
  | 'asyncInvoke'
  | 'codeSigning'
  | 'fileSystems';

function functionPath(functionName: string): string {
  return `${FUNCTIONS_PATH}/${encodeURIComponent(functionName)}`;
}

function versionPath(functionName: string, version: string): string {
  return `${functionPath(functionName)}/versions/${encodeURIComponent(version)}`;
}

/** A form page that works on a version or an alias carries it as ?qualifier=. */
function withQualifier(path: string, qualifier?: string): string {
  return qualifier ? `${path}?${QUALIFIER_SEARCH_PARAM}=${encodeURIComponent(qualifier)}` : path;
}

function withTab(path: string, tab?: FunctionTabId, section?: ConfigurationSectionId): string {
  if (!tab) return path;
  const search = new URLSearchParams({ [TAB_SEARCH_PARAM]: tab });
  if (section) search.set(SUBTAB_SEARCH_PARAM, section);
  return `${path}?${search.toString()}`;
}

export const lambdaPaths = {
  dashboard: DASHBOARD_PATH,
  searchFunctions: `${FUNCTIONS_PATH}?${SEARCH_SEARCH_PARAM}=`,

  layers: LAYERS_PATH,
  createLayer: `${LAYERS_PATH}/create`,
  layerPattern: `${LAYERS_PATH}/:layer`,
  createLayerVersionPattern: `${LAYERS_PATH}/:layer/versions/create`,
  layerVersionPattern: `${LAYERS_PATH}/:layer/versions/:version`,
  layer: (layer: string) => `${LAYERS_PATH}/${encodeURIComponent(layer)}`,
  createLayerVersion: (layer: string) =>
    `${LAYERS_PATH}/${encodeURIComponent(layer)}/versions/create`,
  layerVersion: (layer: string, version: number) =>
    `${LAYERS_PATH}/${encodeURIComponent(layer)}/versions/${version}`,

  capacityProviders: CAPACITY_PROVIDERS_PATH,
  createCapacityProvider: `${CAPACITY_PROVIDERS_PATH}/create`,
  capacityProviderPattern: `${CAPACITY_PROVIDERS_PATH}/:provider`,
  editCapacityProviderPattern: `${CAPACITY_PROVIDERS_PATH}/:provider/edit`,
  capacityProvider: (provider: string) =>
    `${CAPACITY_PROVIDERS_PATH}/${encodeURIComponent(provider)}`,
  editCapacityProvider: (provider: string) =>
    `${CAPACITY_PROVIDERS_PATH}/${encodeURIComponent(provider)}/edit`,

  webFunctions: WEB_FUNCTIONS_PATH,
  createWebFunction: `${WEB_FUNCTIONS_PATH}/create`,
  webFunctionPattern: `${WEB_FUNCTIONS_PATH}/:webFunction`,
  createWebRevisionPattern: `${WEB_FUNCTIONS_PATH}/:webFunction/revisions/create`,
  webRevisionPattern: `${WEB_FUNCTIONS_PATH}/:webFunction/revisions/:revision`,
  createWebEndpointPattern: `${WEB_FUNCTIONS_PATH}/:webFunction/endpoints/create`,
  editWebEndpointPattern: `${WEB_FUNCTIONS_PATH}/:webFunction/endpoints/:endpoint/edit`,
  webFunction: (name: string, tab?: WebFunctionTabId) =>
    `${WEB_FUNCTIONS_PATH}/${encodeURIComponent(name)}${tab ? `?${TAB_SEARCH_PARAM}=${tab}` : ''}`,
  createWebRevision: (name: string) =>
    `${WEB_FUNCTIONS_PATH}/${encodeURIComponent(name)}/revisions/create`,
  webRevision: (name: string, revisionId: string) =>
    `${WEB_FUNCTIONS_PATH}/${encodeURIComponent(name)}/revisions/${encodeURIComponent(revisionId)}`,
  createWebEndpoint: (name: string) =>
    `${WEB_FUNCTIONS_PATH}/${encodeURIComponent(name)}/endpoints/create`,
  editWebEndpoint: (name: string, endpoint: string) =>
    `${WEB_FUNCTIONS_PATH}/${encodeURIComponent(name)}/endpoints/${encodeURIComponent(endpoint)}/edit`,

  microvmImages: MICROVM_IMAGES_PATH,
  createMicrovmImage: `${MICROVM_IMAGES_PATH}/create`,
  microvmImagePattern: `${MICROVM_IMAGES_PATH}/:image`,
  updateMicrovmImagePattern: `${MICROVM_IMAGES_PATH}/:image/update`,
  microvmImageVersionPattern: `${MICROVM_IMAGES_PATH}/:image/versions/:version`,
  microvmImage: (name: string, tab?: MicrovmImageTabId) =>
    `${MICROVM_IMAGES_PATH}/${encodeURIComponent(name)}${tab ? `?${TAB_SEARCH_PARAM}=${tab}` : ''}`,
  updateMicrovmImage: (name: string) => `${MICROVM_IMAGES_PATH}/${encodeURIComponent(name)}/update`,
  microvmImageVersion: (name: string, version: string) =>
    `${MICROVM_IMAGES_PATH}/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}`,
  microvms: MICROVMS_PATH,
  runMicrovmPattern: `${MICROVMS_PATH}/run`,
  microvmPattern: `${MICROVMS_PATH}/:microvm`,
  runMicrovm: (imageName?: string) =>
    `${MICROVMS_PATH}/run${imageName ? `?${IMAGE_SEARCH_PARAM}=${encodeURIComponent(imageName)}` : ''}`,
  microvm: (id: string) => `${MICROVMS_PATH}/${encodeURIComponent(id)}`,

  networkConnectors: NETWORK_CONNECTORS_PATH,
  createNetworkConnector: `${NETWORK_CONNECTORS_PATH}/create`,
  networkConnectorPattern: `${NETWORK_CONNECTORS_PATH}/:connector`,
  editNetworkConnectorPattern: `${NETWORK_CONNECTORS_PATH}/:connector/edit`,
  networkConnector: (name: string) => `${NETWORK_CONNECTORS_PATH}/${encodeURIComponent(name)}`,
  editNetworkConnector: (name: string) =>
    `${NETWORK_CONNECTORS_PATH}/${encodeURIComponent(name)}/edit`,

  codeSigningConfigs: CODE_SIGNING_PATH,
  createCodeSigningConfig: `${CODE_SIGNING_PATH}/create`,
  codeSigningConfigPattern: `${CODE_SIGNING_PATH}/:arn`,
  editCodeSigningConfigPattern: `${CODE_SIGNING_PATH}/:arn/edit`,
  codeSigningConfig: (arn: string) => `${CODE_SIGNING_PATH}/${encodeURIComponent(arn)}`,
  editCodeSigningConfig: (arn: string) => `${CODE_SIGNING_PATH}/${encodeURIComponent(arn)}/edit`,

  eventSourceMappings: EVENT_SOURCE_MAPPINGS_PATH,
  createEventSourceMapping: `${EVENT_SOURCE_MAPPINGS_PATH}/create`,
  eventSourceMappingPattern: `${EVENT_SOURCE_MAPPINGS_PATH}/:uuid`,
  editEventSourceMappingPattern: `${EVENT_SOURCE_MAPPINGS_PATH}/:uuid/edit`,
  eventSourceMapping: (uuid: string) => `${EVENT_SOURCE_MAPPINGS_PATH}/${encodeURIComponent(uuid)}`,
  editEventSourceMapping: (uuid: string) =>
    `${EVENT_SOURCE_MAPPINGS_PATH}/${encodeURIComponent(uuid)}/edit`,

  functions: FUNCTIONS_PATH,
  // "create" cannot be a function route; register the static patterns before the :name ones.
  createFunction: `${FUNCTIONS_PATH}/create`,
  functionPattern: `${FUNCTIONS_PATH}/:name`,
  editBasicSettingsPattern: `${FUNCTIONS_PATH}/:name/edit/basic-settings`,
  editEnvironmentVariablesPattern: `${FUNCTIONS_PATH}/:name/edit/environment-variables`,
  editRuntimeSettingsPattern: `${FUNCTIONS_PATH}/:name/edit/runtime-settings`,
  editFunctionUrlPattern: `${FUNCTIONS_PATH}/:name/edit/function-url`,
  editConcurrencyPattern: `${FUNCTIONS_PATH}/:name/edit/concurrency`,
  editProvisionedConcurrencyPattern: `${FUNCTIONS_PATH}/:name/edit/provisioned-concurrency`,
  editRecursiveLoopPattern: `${FUNCTIONS_PATH}/:name/edit/recursive-loop-detection`,
  editAsyncInvocationPattern: `${FUNCTIONS_PATH}/:name/edit/asynchronous-invocation`,
  addDestinationPattern: `${FUNCTIONS_PATH}/:name/add/destination`,
  editVpcPattern: `${FUNCTIONS_PATH}/:name/edit/vpc`,
  editFileSystemPattern: `${FUNCTIONS_PATH}/:name/edit/file-system`,
  editLoggingPattern: `${FUNCTIONS_PATH}/:name/edit/logging`,
  editMonitoringToolsPattern: `${FUNCTIONS_PATH}/:name/edit/monitoring-tools`,
  manageTagsPattern: `${FUNCTIONS_PATH}/:name/edit/tags`,
  connectDatabasePattern: `${FUNCTIONS_PATH}/:name/add/rds-database`,
  editCodeSigningPattern: `${FUNCTIONS_PATH}/:name/edit/code-signing`,
  addLayerPattern: `${FUNCTIONS_PATH}/:name/add/layer`,
  editLayersPattern: `${FUNCTIONS_PATH}/:name/edit/layers`,
  editRuntimeManagementPattern: `${FUNCTIONS_PATH}/:name/edit/runtime-management`,
  addTriggerPattern: `${FUNCTIONS_PATH}/:name/add/trigger`,
  editTriggerPattern: `${FUNCTIONS_PATH}/:name/edit/trigger/:uuid`,
  addPermissionsPattern: `${FUNCTIONS_PATH}/:name/add/permissions`,
  editPermissionsPattern: `${FUNCTIONS_PATH}/:name/edit/permissions/:sid`,
  createAliasPattern: `${FUNCTIONS_PATH}/:name/create/alias`,
  aliasPattern: `${FUNCTIONS_PATH}/:name/aliases/:alias`,
  editAliasPattern: `${FUNCTIONS_PATH}/:name/aliases/:alias/edit`,
  versionPattern: `${FUNCTIONS_PATH}/:name/versions/:version`,
  /** The execution ARN is one URL-encoded segment. */
  durableExecutionPattern: `${FUNCTIONS_PATH}/:name/durable-executions/:executionArn`,

  /** The detail page, optionally on a tab and a Configuration section. */
  function: (functionName: string, tab?: FunctionTabId, section?: ConfigurationSectionId) =>
    withTab(functionPath(functionName), tab, section),
  editBasicSettings: (functionName: string) => `${functionPath(functionName)}/edit/basic-settings`,
  editEnvironmentVariables: (functionName: string) =>
    `${functionPath(functionName)}/edit/environment-variables`,
  editRuntimeSettings: (functionName: string) =>
    `${functionPath(functionName)}/edit/runtime-settings`,
  editFunctionUrl: (functionName: string) => `${functionPath(functionName)}/edit/function-url`,
  editConcurrency: (functionName: string) => `${functionPath(functionName)}/edit/concurrency`,
  editProvisionedConcurrency: (functionName: string, qualifier?: string) =>
    withQualifier(`${functionPath(functionName)}/edit/provisioned-concurrency`, qualifier),
  editRecursiveLoop: (functionName: string) =>
    `${functionPath(functionName)}/edit/recursive-loop-detection`,
  editAsyncInvocation: (functionName: string, qualifier?: string) =>
    withQualifier(`${functionPath(functionName)}/edit/asynchronous-invocation`, qualifier),
  addDestination: (functionName: string, qualifier?: string) =>
    withQualifier(`${functionPath(functionName)}/add/destination`, qualifier),
  editVpc: (functionName: string) => `${functionPath(functionName)}/edit/vpc`,
  editFileSystem: (functionName: string) => `${functionPath(functionName)}/edit/file-system`,
  editLogging: (functionName: string) => `${functionPath(functionName)}/edit/logging`,
  editMonitoringTools: (functionName: string) =>
    `${functionPath(functionName)}/edit/monitoring-tools`,
  manageTags: (functionName: string) => `${functionPath(functionName)}/edit/tags`,
  connectDatabase: (functionName: string) => `${functionPath(functionName)}/add/rds-database`,
  editCodeSigning: (functionName: string) => `${functionPath(functionName)}/edit/code-signing`,
  addLayer: (functionName: string) => `${functionPath(functionName)}/add/layer`,
  editLayers: (functionName: string) => `${functionPath(functionName)}/edit/layers`,
  editRuntimeManagement: (functionName: string) =>
    `${functionPath(functionName)}/edit/runtime-management`,
  addTrigger: (functionName: string, qualifier?: string) =>
    withQualifier(`${functionPath(functionName)}/add/trigger`, qualifier),
  editTrigger: (functionName: string, uuid: string, qualifier?: string) =>
    withQualifier(
      `${functionPath(functionName)}/edit/trigger/${encodeURIComponent(uuid)}`,
      qualifier,
    ),
  addPermissions: (functionName: string, qualifier?: string) =>
    withQualifier(`${functionPath(functionName)}/add/permissions`, qualifier),
  editPermissions: (functionName: string, statementId: string, qualifier?: string) =>
    withQualifier(
      `${functionPath(functionName)}/edit/permissions/${encodeURIComponent(statementId)}`,
      qualifier,
    ),
  createAlias: (functionName: string) => `${functionPath(functionName)}/create/alias`,
  alias: (functionName: string, aliasName: string) =>
    `${functionPath(functionName)}/aliases/${encodeURIComponent(aliasName)}`,
  editAlias: (functionName: string, aliasName: string) =>
    `${functionPath(functionName)}/aliases/${encodeURIComponent(aliasName)}/edit`,
  version: (
    functionName: string,
    version: string,
    tab?: FunctionTabId,
    section?: ConfigurationSectionId,
  ) => withTab(versionPath(functionName, version), tab, section),
  /** A Configuration section of the function or, with a version, of that version. */
  configuration: (functionName: string, section: ConfigurationSectionId, version?: string) =>
    withTab(
      version ? versionPath(functionName, version) : functionPath(functionName),
      'configure',
      section,
    ),
  durableExecution: (functionName: string, executionArn: string) =>
    `${functionPath(functionName)}/durable-executions/${encodeURIComponent(executionArn)}`,
};

/** Pages of other services, linked by path only (contracts agreed for Wave 3). */
export const externalPaths = {
  iamRole: (roleName: string) => `/iam/roles/${encodeURIComponent(roleName)}`,
  logGroup: (logGroupName: string) => `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`,
  logStream: (logGroupName: string, logStreamName: string) =>
    `/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}/streams/${encodeURIComponent(logStreamName)}`,
  sqsQueue: (queueName: string) => `/sqs/queues/${encodeURIComponent(queueName)}`,
  snsTopic: (topicArn: string) => `/sns/topics/${encodeURIComponent(topicArn)}`,
  eventBridgeRule: (eventBusName: string, ruleName: string) =>
    `/eventbridge/rules/${encodeURIComponent(eventBusName)}/${encodeURIComponent(ruleName)}`,
  /** WebSocket APIs have no page of their own. */
  api: (apiType: 'HTTP' | 'WEBSOCKET' | 'REST', apiId: string) =>
    apiType === 'WEBSOCKET'
      ? '/apigateway/apis'
      : `/apigateway/apis/${apiType.toLowerCase()}/${encodeURIComponent(apiId)}`,
  loadBalancer: (loadBalancerName: string) =>
    `/ec2/load-balancers/${encodeURIComponent(loadBalancerName)}`,
  /** The user pool page that sets Lambda triggers. */
  userPoolExtensions: (userPoolId: string) =>
    `/cognito/user-pools/${encodeURIComponent(userPoolId)}/authentication/extensions`,
  eventBus: (eventBusName: string) =>
    `/eventbridge/event-buses/${encodeURIComponent(eventBusName)}`,
  s3Bucket: (bucketName: string) => `/s3/buckets/${encodeURIComponent(bucketName)}`,
  dynamodbTable: (tableName: string) => `/dynamodb/tables/${encodeURIComponent(tableName)}`,
  rdsDatabase: (kind: 'instance' | 'cluster', identifier: string) =>
    `/rds/databases/${kind}s/${encodeURIComponent(identifier)}`,
  /** Another Lambda function, as a destination or a trigger shows it. */
  lambdaFunction: (functionName: string) => functionPath(functionName),
};
