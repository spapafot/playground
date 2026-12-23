import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { queryKeys } from '../../../api/queries';
import { invalidateEc2Areas } from '../../ec2/ec2-query-keys';
import { LOAD_BALANCING_AREAS } from '../../ec2/load-balancers/load-balancers-queries';
import { clustersApi, type TaskListFilter } from './clusters-api';
import { isServiceMoving, isTaskMoving } from './clusters-format';
import type {
  ClusterDetail,
  ClusterSettingsInput,
  ClusterSummary,
  CreateClusterInput,
  CreateServiceInput,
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

/** The emulator moves tasks and deployments along within a second or two. */
export const MOVING_POLL_INTERVAL_MS = 2000;

// "cluster" and "pickers" keep a cluster's own keys apart from the list and the form pickers
export const clustersQueryKeys = {
  all: ['ecs', 'clusters'] as const,
  list: ['ecs', 'clusters', 'list'] as const,
  /** Prefix of every query about one cluster: its detail, services and tasks. */
  cluster: (cluster: string) => ['ecs', 'clusters', 'cluster', cluster] as const,
  clusterDetail: (cluster: string) => ['ecs', 'clusters', 'cluster', cluster, 'detail'] as const,
  services: (cluster: string) => ['ecs', 'clusters', 'cluster', cluster, 'services'] as const,
  service: (cluster: string, service: string) =>
    ['ecs', 'clusters', 'cluster', cluster, 'service', service] as const,
  tasks: (cluster: string, filter?: TaskListFilter) =>
    filter
      ? ([
          'ecs',
          'clusters',
          'cluster',
          cluster,
          'tasks',
          filter.desiredStatus,
          filter.serviceName ?? '',
        ] as const)
      : (['ecs', 'clusters', 'cluster', cluster, 'tasks'] as const),
  task: (cluster: string, taskId: string) =>
    ['ecs', 'clusters', 'cluster', cluster, 'task', taskId] as const,
  families: ['ecs', 'clusters', 'pickers', 'families'] as const,
  revisions: (family: string) => ['ecs', 'clusters', 'pickers', 'revisions', family] as const,
  taskDefinition: (family: string, revision: number) =>
    ['ecs', 'clusters', 'pickers', 'task-definition', family, revision] as const,
  /** Creating a cluster or a service can make a Cloud Map namespace. */
  namespaces: ['ecs', 'clusters', 'namespaces'] as const,
  kmsKeys: ['ecs', 'clusters', 'pickers', 'kms-keys'] as const,
};

export function useClusters(): UseQueryResult<ClusterSummary[], ApiError> {
  return useQuery<ClusterSummary[], ApiError>({
    queryKey: clustersQueryKeys.list,
    queryFn: clustersApi.listClusters,
  });
}

export function useCluster(cluster: string): UseQueryResult<ClusterDetail, ApiError> {
  return useQuery<ClusterDetail, ApiError>({
    queryKey: clustersQueryKeys.clusterDetail(cluster),
    queryFn: () => clustersApi.getCluster(cluster),
    refetchInterval: (query) => {
      const detail = query.state.data;
      const isMoving =
        detail !== undefined &&
        (detail.pendingTasksCount > 0 || (detail.drainingServicesCount ?? 0) > 0);
      return isMoving ? MOVING_POLL_INTERVAL_MS : false;
    },
  });
}

export function useServices(cluster: string): UseQueryResult<ServiceSummary[], ApiError> {
  return useQuery<ServiceSummary[], ApiError>({
    queryKey: clustersQueryKeys.services(cluster),
    queryFn: () => clustersApi.listServices(cluster),
    refetchInterval: (query) =>
      query.state.data?.some(isServiceMoving) ? MOVING_POLL_INTERVAL_MS : false,
  });
}

export function useService(
  cluster: string,
  service: string,
): UseQueryResult<ServiceDetail, ApiError> {
  return useQuery<ServiceDetail, ApiError>({
    queryKey: clustersQueryKeys.service(cluster, service),
    queryFn: () => clustersApi.getService(cluster, service),
    refetchInterval: (query) => {
      const detail = query.state.data;
      return detail && isServiceMoving(detail) ? MOVING_POLL_INTERVAL_MS : false;
    },
  });
}

export function useTasks(
  cluster: string,
  filter: TaskListFilter,
): UseQueryResult<TaskSummary[], ApiError> {
  return useQuery<TaskSummary[], ApiError>({
    queryKey: clustersQueryKeys.tasks(cluster, filter),
    queryFn: () => clustersApi.listTasks(cluster, filter),
    refetchInterval: (query) =>
      query.state.data?.some(isTaskMoving) ? MOVING_POLL_INTERVAL_MS : false,
  });
}

export function useTask(cluster: string, taskId: string): UseQueryResult<TaskDetail, ApiError> {
  return useQuery<TaskDetail, ApiError>({
    queryKey: clustersQueryKeys.task(cluster, taskId),
    queryFn: () => clustersApi.getTask(cluster, taskId),
    refetchInterval: (query) => {
      const task = query.state.data;
      return task && isTaskMoving(task) ? MOVING_POLL_INTERVAL_MS : false;
    },
  });
}

export function useTaskDefinitionFamilies(): UseQueryResult<TaskDefinitionFamily[], ApiError> {
  return useQuery<TaskDefinitionFamily[], ApiError>({
    queryKey: clustersQueryKeys.families,
    queryFn: clustersApi.listTaskDefinitionFamilies,
  });
}

export function useTaskDefinitionRevisions(
  family: string | null,
): UseQueryResult<TaskDefinitionRevision[], ApiError> {
  return useQuery<TaskDefinitionRevision[], ApiError>({
    queryKey: clustersQueryKeys.revisions(family ?? ''),
    queryFn: () => clustersApi.listTaskDefinitionRevisions(family ?? ''),
    enabled: family !== null,
  });
}

export function useTaskDefinition(
  family: string | null,
  revision: number | null,
): UseQueryResult<TaskDefinitionDetail, ApiError> {
  return useQuery<TaskDefinitionDetail, ApiError>({
    queryKey: clustersQueryKeys.taskDefinition(family ?? '', revision ?? 0),
    queryFn: () => clustersApi.getTaskDefinition(family ?? '', revision ?? 0),
    enabled: family !== null && revision !== null,
  });
}

export function useKmsKeyOptions(): UseQueryResult<KmsKeyOption[], ApiError> {
  return useQuery<KmsKeyOption[], ApiError>({
    queryKey: clustersQueryKeys.kmsKeys,
    queryFn: clustersApi.listKmsKeys,
  });
}

async function refreshCluster(queryClient: QueryClient, cluster: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: clustersQueryKeys.list, exact: true }),
    queryClient.invalidateQueries({ queryKey: clustersQueryKeys.cluster(cluster) }),
    queryClient.invalidateQueries({ queryKey: clustersQueryKeys.namespaces }),
  ]);
}

/** A service can create a load balancer, listener and target group, and changes their targets. */
async function refreshLoadBalancers(queryClient: QueryClient): Promise<void> {
  await invalidateEc2Areas(queryClient, LOAD_BALANCING_AREAS);
}

export function useCreateCluster(): UseMutationResult<ClusterDetail, ApiError, CreateClusterInput> {
  const queryClient = useQueryClient();
  return useMutation<ClusterDetail, ApiError, CreateClusterInput>({
    mutationFn: clustersApi.createCluster,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: clustersQueryKeys.list, exact: true }),
        queryClient.invalidateQueries({ queryKey: clustersQueryKeys.namespaces }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useUpdateCluster(
  cluster: string,
): UseMutationResult<ClusterDetail, ApiError, ClusterSettingsInput> {
  const queryClient = useQueryClient();
  return useMutation<ClusterDetail, ApiError, ClusterSettingsInput>({
    mutationFn: (input) => clustersApi.updateCluster(cluster, input),
    onSuccess: () => refreshCluster(queryClient, cluster),
  });
}

export function useDeleteCluster(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: clustersApi.deleteCluster,
    onSuccess: async () => {
      // Only the list: refetching the deleted cluster's page would show a 404 before it leaves
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: clustersQueryKeys.list, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useSetClusterTags(cluster: string): UseMutationResult<void, ApiError, TagMap> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TagMap>({
    mutationFn: (tags) => clustersApi.setClusterTags(cluster, tags),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: clustersQueryKeys.clusterDetail(cluster) }),
  });
}

export interface CreateServiceVariables {
  cluster: string;
  input: CreateServiceInput;
}

export function useCreateService(): UseMutationResult<
  ServiceDetail,
  ApiError,
  CreateServiceVariables
> {
  const queryClient = useQueryClient();
  return useMutation<ServiceDetail, ApiError, CreateServiceVariables>({
    mutationFn: ({ cluster, input }) => clustersApi.createService(cluster, input),
    onSuccess: (_service, { cluster, input }) =>
      Promise.all([
        refreshCluster(queryClient, cluster),
        input.loadBalancing ? refreshLoadBalancers(queryClient) : undefined,
      ]),
  });
}

export function useUpdateService(
  cluster: string,
  service: string,
): UseMutationResult<ServiceDetail, ApiError, UpdateServiceInput> {
  const queryClient = useQueryClient();
  return useMutation<ServiceDetail, ApiError, UpdateServiceInput>({
    mutationFn: (input) => clustersApi.updateService(cluster, service, input),
    onSuccess: (_service, input) =>
      Promise.all([
        refreshCluster(queryClient, cluster),
        input.loadBalancing === undefined ? undefined : refreshLoadBalancers(queryClient),
      ]),
  });
}

export interface DeleteServiceVariables {
  service: string;
  force: boolean;
}

export function useDeleteService(
  cluster: string,
): UseMutationResult<void, ApiError, DeleteServiceVariables> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, DeleteServiceVariables>({
    mutationFn: ({ service, force }) => clustersApi.deleteService(cluster, service, force),
    onSuccess: () => refreshCluster(queryClient, cluster),
  });
}

export function useSetServiceTags(
  cluster: string,
  service: string,
): UseMutationResult<void, ApiError, TagMap> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TagMap>({
    mutationFn: (tags) => clustersApi.setServiceTags(cluster, service, tags),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: clustersQueryKeys.service(cluster, service) }),
  });
}

export interface RunTaskVariables {
  cluster: string;
  input: RunTaskInput;
}

export function useRunTask(): UseMutationResult<RunTaskResult, ApiError, RunTaskVariables> {
  const queryClient = useQueryClient();
  return useMutation<RunTaskResult, ApiError, RunTaskVariables>({
    mutationFn: ({ cluster, input }) => clustersApi.runTask(cluster, input),
    onSuccess: (_result, { cluster }) => refreshCluster(queryClient, cluster),
  });
}

export function useStopTasks(
  cluster: string,
): UseMutationResult<StopTasksResult, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<StopTasksResult, ApiError, string[]>({
    mutationFn: (taskIds) => clustersApi.stopTasks(cluster, taskIds),
    onSuccess: () => refreshCluster(queryClient, cluster),
  });
}

export function useSetTaskTags(
  cluster: string,
  taskId: string,
): UseMutationResult<void, ApiError, TagMap> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, TagMap>({
    mutationFn: (tags) => clustersApi.setTaskTags(cluster, taskId, tags),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: clustersQueryKeys.task(cluster, taskId) }),
  });
}
