import { request } from '../../../api/client';
import type {
  ClusterDetail,
  ClusterSettingsInput,
  ClusterSummary,
  CreateClusterInput,
  CreateServiceInput,
  DesiredStatusFilter,
  KmsKeyOption,
  RunTaskInput,
  RunTaskResult,
  ServiceDetail,
  ServiceSummary,
  StopTasksResult,
  TagMap,
  TaskDefinitionDetail,
  TaskDefinitionFamily,
  TaskDefinitionRevision,
  TaskDetail,
  TaskSummary,
  UpdateServiceInput,
} from './clusters-types';

// Names are single URL segments: cluster and service names and task IDs never hold "/"
export function clusterApiPath(cluster: string): string {
  return `/ecs/clusters/${encodeURIComponent(cluster)}`;
}

export function serviceApiPath(cluster: string, service: string): string {
  return `${clusterApiPath(cluster)}/services/${encodeURIComponent(service)}`;
}

export function taskApiPath(cluster: string, taskId: string): string {
  return `${clusterApiPath(cluster)}/tasks/${encodeURIComponent(taskId)}`;
}

export interface TaskListFilter {
  desiredStatus: DesiredStatusFilter;
  serviceName?: string;
}

function taskListQuery(filter: TaskListFilter): string {
  const query = new URLSearchParams({ desiredStatus: filter.desiredStatus });
  if (filter.serviceName) query.set('serviceName', filter.serviceName);
  return query.toString();
}

export const clustersApi = {
  listClusters: async (): Promise<ClusterSummary[]> =>
    (await request<{ clusters: ClusterSummary[] }>('/ecs/clusters')).clusters,

  getCluster: async (cluster: string): Promise<ClusterDetail> =>
    (await request<{ cluster: ClusterDetail }>(clusterApiPath(cluster))).cluster,

  createCluster: async (input: CreateClusterInput): Promise<ClusterDetail> =>
    (
      await request<{ cluster: ClusterDetail }>('/ecs/clusters', {
        method: 'POST',
        body: input,
      })
    ).cluster,

  updateCluster: async (cluster: string, input: ClusterSettingsInput): Promise<ClusterDetail> =>
    (
      await request<{ cluster: ClusterDetail }>(clusterApiPath(cluster), {
        method: 'PATCH',
        body: input,
      })
    ).cluster,

  deleteCluster: (cluster: string): Promise<void> =>
    request<void>(clusterApiPath(cluster), { method: 'DELETE' }),

  setClusterTags: (cluster: string, tags: TagMap): Promise<void> =>
    request<void>(`${clusterApiPath(cluster)}/tags`, { method: 'PUT', body: { tags } }),

  listServices: async (cluster: string): Promise<ServiceSummary[]> =>
    (await request<{ services: ServiceSummary[] }>(`${clusterApiPath(cluster)}/services`)).services,

  getService: async (cluster: string, service: string): Promise<ServiceDetail> =>
    (await request<{ service: ServiceDetail }>(serviceApiPath(cluster, service))).service,

  createService: async (cluster: string, input: CreateServiceInput): Promise<ServiceDetail> =>
    (
      await request<{ service: ServiceDetail }>(`${clusterApiPath(cluster)}/services`, {
        method: 'POST',
        body: input,
      })
    ).service,

  updateService: async (
    cluster: string,
    service: string,
    input: UpdateServiceInput,
  ): Promise<ServiceDetail> =>
    (
      await request<{ service: ServiceDetail }>(serviceApiPath(cluster, service), {
        method: 'PATCH',
        body: input,
      })
    ).service,

  deleteService: (cluster: string, service: string, force: boolean): Promise<void> =>
    request<void>(`${serviceApiPath(cluster, service)}?force=${String(force)}`, {
      method: 'DELETE',
    }),

  setServiceTags: (cluster: string, service: string, tags: TagMap): Promise<void> =>
    request<void>(`${serviceApiPath(cluster, service)}/tags`, { method: 'PUT', body: { tags } }),

  listTasks: async (cluster: string, filter: TaskListFilter): Promise<TaskSummary[]> =>
    (
      await request<{ tasks: TaskSummary[] }>(
        `${clusterApiPath(cluster)}/tasks?${taskListQuery(filter)}`,
      )
    ).tasks,

  getTask: async (cluster: string, taskId: string): Promise<TaskDetail> =>
    (await request<{ task: TaskDetail }>(taskApiPath(cluster, taskId))).task,

  runTask: (cluster: string, input: RunTaskInput): Promise<RunTaskResult> =>
    request<RunTaskResult>(`${clusterApiPath(cluster)}/tasks`, { method: 'POST', body: input }),

  stopTasks: (cluster: string, taskIds: string[]): Promise<StopTasksResult> =>
    request<StopTasksResult>(`${clusterApiPath(cluster)}/tasks/stop`, {
      method: 'POST',
      body: { taskIds },
    }),

  setTaskTags: (cluster: string, taskId: string, tags: TagMap): Promise<void> =>
    request<void>(`${taskApiPath(cluster, taskId)}/tags`, { method: 'PUT', body: { tags } }),

  // The task definitions area's routes, read by the Create service and Run task pickers
  listTaskDefinitionFamilies: async (): Promise<TaskDefinitionFamily[]> =>
    (await request<{ families: TaskDefinitionFamily[] }>('/ecs/task-definitions?status=ACTIVE'))
      .families,

  listTaskDefinitionRevisions: async (family: string): Promise<TaskDefinitionRevision[]> =>
    (
      await request<{ revisions: TaskDefinitionRevision[] }>(
        `/ecs/task-definitions/${encodeURIComponent(family)}`,
      )
    ).revisions,

  getTaskDefinition: async (family: string, revision: number): Promise<TaskDefinitionDetail> =>
    (
      await request<{ taskDefinition: TaskDefinitionDetail }>(
        `/ecs/task-definitions/${encodeURIComponent(family)}/${revision}`,
      )
    ).taskDefinition,

  // The KMS area's customer managed keys, for the ECS Exec and storage key fields
  listKmsKeys: async (): Promise<KmsKeyOption[]> =>
    (await request<{ keys: KmsKeyOption[] }>('/kms/keys?manager=customer')).keys,
};
