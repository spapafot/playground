export const ECS_BASE_PATH = '/ecs';

const CLUSTERS_PATH = `${ECS_BASE_PATH}/clusters`;
const TASK_DEFINITIONS_PATH = `${ECS_BASE_PATH}/task-definitions`;
/** Resource pages keep their open tab in ?tab=, so a link can open one. */
export const TAB_SEARCH_PARAM = 'tab';
/** Create service and Run task preselect "<family>:<revision>", or a family's latest revision. */
export const TASK_DEFINITION_SEARCH_PARAM = 'taskDefinition';

export type ClusterTabId =
  | 'services'
  | 'tasks'
  | 'infrastructure'
  | 'metrics'
  | 'scheduled-tasks'
  | 'configuration'
  | 'event-history'
  | 'tags';
export const CLUSTER_TAB_IDS: readonly ClusterTabId[] = [
  'services',
  'tasks',
  'infrastructure',
  'metrics',
  'scheduled-tasks',
  'configuration',
  'event-history',
  'tags',
];

export type ServiceTabId =
  | 'tasks'
  | 'metrics'
  | 'logs'
  | 'deployments'
  | 'events'
  | 'configuration'
  | 'autoscaling'
  | 'service-connect'
  | 'tags';
export const SERVICE_TAB_IDS: readonly ServiceTabId[] = [
  'tasks',
  'metrics',
  'logs',
  'deployments',
  'events',
  'configuration',
  'autoscaling',
  'service-connect',
  'tags',
];

export type TaskTabId = 'configuration' | 'logs' | 'networking' | 'volumes' | 'tags';
export const TASK_TAB_IDS: readonly TaskTabId[] = [
  'configuration',
  'logs',
  'networking',
  'volumes',
  'tags',
];

export type RevisionTabId = 'containers' | 'json' | 'storage' | 'tags';
export const REVISION_TAB_IDS: readonly RevisionTabId[] = ['containers', 'json', 'storage', 'tags'];

/** Reads a tab from ?tab=, falling back to the first one. */
export function readTab<Tab extends string>(
  searchParams: URLSearchParams,
  tabIds: readonly Tab[],
): Tab {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return tabIds.find((id) => id === tab) ?? (tabIds[0] as Tab);
}

// Names are URL-encoded path segments; ECS names never hold "/", task IDs and revisions neither
function segment(value: string | number): string {
  return encodeURIComponent(String(value));
}

function withTab(path: string, tab: string | undefined): string {
  return tab ? `${path}?${TAB_SEARCH_PARAM}=${tab}` : path;
}

function clusterPath(cluster: string, tab?: ClusterTabId): string {
  return withTab(`${CLUSTERS_PATH}/${segment(cluster)}`, tab);
}

function servicePath(cluster: string, service: string, tab?: ServiceTabId): string {
  return withTab(`${clusterPath(cluster)}/services/${segment(service)}`, tab);
}

function taskDefinitionFamilyPath(family: string): string {
  return `${TASK_DEFINITIONS_PATH}/${segment(family)}`;
}

function revisionPath(family: string, revision: string | number, tab?: RevisionTabId): string {
  return withTab(`${taskDefinitionFamilyPath(family)}/${segment(revision)}`, tab);
}

/** The revision page of "family:revision", or the family page when there is no revision. */
function taskDefinitionPath(taskDefinition: string): string {
  const separator = taskDefinition.lastIndexOf(':');
  if (separator < 0) return taskDefinitionFamilyPath(taskDefinition);
  return revisionPath(taskDefinition.slice(0, separator), taskDefinition.slice(separator + 1));
}

/**
 * Every ECS page. Static segments ("create", "run-task") are registered before the routes with
 * a parameter in the same position.
 */
export const ecsPaths = {
  clusters: CLUSTERS_PATH,
  createCluster: `${CLUSTERS_PATH}/create`,
  clusterPattern: `${CLUSTERS_PATH}/:cluster`,
  cluster: clusterPath,
  updateClusterPattern: `${CLUSTERS_PATH}/:cluster/update`,
  updateCluster: (cluster: string) => `${clusterPath(cluster)}/update`,
  createServicePattern: `${CLUSTERS_PATH}/:cluster/services/create`,
  createService: (cluster: string) => `${clusterPath(cluster)}/services/create`,
  servicePattern: `${CLUSTERS_PATH}/:cluster/services/:service`,
  service: servicePath,
  updateServicePattern: `${CLUSTERS_PATH}/:cluster/services/:service/update`,
  updateService: (cluster: string, service: string) => `${servicePath(cluster, service)}/update`,
  runTaskPattern: `${CLUSTERS_PATH}/:cluster/run-task`,
  runTask: (cluster: string) => `${clusterPath(cluster)}/run-task`,
  createScheduledTaskPattern: `${CLUSTERS_PATH}/:cluster/scheduled-tasks/create`,
  createScheduledTask: (cluster: string) => `${clusterPath(cluster)}/scheduled-tasks/create`,
  editScheduledTaskPattern: `${CLUSTERS_PATH}/:cluster/scheduled-tasks/:rule/edit`,
  editScheduledTask: (cluster: string, ruleName: string) =>
    `${clusterPath(cluster)}/scheduled-tasks/${segment(ruleName)}/edit`,
  taskPattern: `${CLUSTERS_PATH}/:cluster/tasks/:task`,
  /** The task ID, the last segment of the task ARN. */
  task: (cluster: string, taskId: string, tab?: TaskTabId) =>
    withTab(`${clusterPath(cluster)}/tasks/${segment(taskId)}`, tab),
  taskDefinitions: TASK_DEFINITIONS_PATH,
  createTaskDefinition: `${TASK_DEFINITIONS_PATH}/create`,
  taskDefinitionFamilyPattern: `${TASK_DEFINITIONS_PATH}/:family`,
  taskDefinitionFamily: taskDefinitionFamilyPath,
  revisionPattern: `${TASK_DEFINITIONS_PATH}/:family/:revision`,
  revision: revisionPath,
  taskDefinition: taskDefinitionPath,
  createRevisionPattern: `${TASK_DEFINITIONS_PATH}/:family/:revision/create-revision`,
  createRevision: (family: string, revision: string | number) =>
    `${revisionPath(family, revision)}/create-revision`,
  accountSettings: `${ECS_BASE_PATH}/account-settings`,
  editAccountSettings: `${ECS_BASE_PATH}/account-settings/edit`,
};
