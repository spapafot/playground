export const ECS_BASE_PATH = '/ecs';

const CLUSTERS_PATH = `${ECS_BASE_PATH}/clusters`;
const TASK_DEFINITIONS_PATH = `${ECS_BASE_PATH}/task-definitions`;
export const CLUSTER_TAB_SEARCH_PARAM = 'tab';

/** The tabs of a cluster page, kept in ?tab= so a link can open one. */
export type ClusterTabId = 'services' | 'tasks' | 'infrastructure' | 'tags';
export const DEFAULT_CLUSTER_TAB: ClusterTabId = 'services';

// Names are URL-encoded path segments; ECS names never hold "/", task IDs and revisions neither
function segment(value: string | number): string {
  return encodeURIComponent(String(value));
}

function clusterPath(cluster: string, tab?: ClusterTabId): string {
  const path = `${CLUSTERS_PATH}/${segment(cluster)}`;
  return tab ? `${path}?${CLUSTER_TAB_SEARCH_PARAM}=${tab}` : path;
}

function taskDefinitionFamilyPath(family: string): string {
  return `${TASK_DEFINITIONS_PATH}/${segment(family)}`;
}

function revisionPath(family: string, revision: string | number): string {
  return `${taskDefinitionFamilyPath(family)}/${segment(revision)}`;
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
  createServicePattern: `${CLUSTERS_PATH}/:cluster/services/create`,
  createService: (cluster: string) => `${clusterPath(cluster)}/services/create`,
  servicePattern: `${CLUSTERS_PATH}/:cluster/services/:service`,
  service: (cluster: string, service: string) =>
    `${clusterPath(cluster)}/services/${segment(service)}`,
  updateServicePattern: `${CLUSTERS_PATH}/:cluster/services/:service/update`,
  updateService: (cluster: string, service: string) =>
    `${clusterPath(cluster)}/services/${segment(service)}/update`,
  runTaskPattern: `${CLUSTERS_PATH}/:cluster/run-task`,
  runTask: (cluster: string) => `${clusterPath(cluster)}/run-task`,
  taskPattern: `${CLUSTERS_PATH}/:cluster/tasks/:task`,
  /** The task ID, the last segment of the task ARN. */
  task: (cluster: string, taskId: string) => `${clusterPath(cluster)}/tasks/${segment(taskId)}`,
  taskDefinitions: TASK_DEFINITIONS_PATH,
  createTaskDefinition: `${TASK_DEFINITIONS_PATH}/create`,
  taskDefinitionFamilyPattern: `${TASK_DEFINITIONS_PATH}/:family`,
  taskDefinitionFamily: taskDefinitionFamilyPath,
  revisionPattern: `${TASK_DEFINITIONS_PATH}/:family/:revision`,
  revision: revisionPath,
  createRevisionPattern: `${TASK_DEFINITIONS_PATH}/:family/:revision/create-revision`,
  createRevision: (family: string, revision: string | number) =>
    `${revisionPath(family, revision)}/create-revision`,
  accountSettings: `${ECS_BASE_PATH}/account-settings`,
  editAccountSettings: `${ECS_BASE_PATH}/account-settings/edit`,
};
