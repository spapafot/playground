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
import { taskDefinitionsApi } from './task-definitions-api';
import type {
  ClusterOption,
  EcrRepositoryOption,
  FamilyStatusFilter,
  RegisterTaskDefinitionInput,
  RoleOption,
  TaskDefinition,
  TaskDefinitionDetail,
  TaskDefinitionFamily,
  TaskDefinitionRevision,
} from './task-definitions-types';

export const taskDefinitionQueryKeys = {
  all: ['ecs', 'task-definitions'] as const,
  /** Prefix of the list in every status. */
  lists: ['ecs', 'task-definitions', 'list'] as const,
  list: (status: FamilyStatusFilter) => ['ecs', 'task-definitions', 'list', status] as const,
  /** Prefix of every family's revisions and every revision. */
  families: ['ecs', 'task-definitions', 'family'] as const,
  family: (family: string) => ['ecs', 'task-definitions', 'family', family] as const,
  revision: (family: string, revision: number) =>
    ['ecs', 'task-definitions', 'family', family, revision] as const,
  clusters: ['ecs', 'task-definitions', 'clusters'] as const,
  roles: ['ecs', 'task-definitions', 'roles'] as const,
  ecrRepositories: ['ecs', 'task-definitions', 'ecr-repositories'] as const,
  ecrImageTags: (repositoryName: string) =>
    ['ecs', 'task-definitions', 'ecr-repositories', repositoryName] as const,
};

/** Every list, family and revision may show a changed revision; refetch them all. */
async function invalidateTaskDefinitions(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: taskDefinitionQueryKeys.lists }),
    queryClient.invalidateQueries({ queryKey: taskDefinitionQueryKeys.families }),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}

export function useTaskDefinitionFamilies(
  status: FamilyStatusFilter,
): UseQueryResult<TaskDefinitionFamily[], ApiError> {
  return useQuery<TaskDefinitionFamily[], ApiError>({
    queryKey: taskDefinitionQueryKeys.list(status),
    queryFn: () => taskDefinitionsApi.listFamilies(status),
  });
}

export function useRevisions(family: string): UseQueryResult<TaskDefinitionRevision[], ApiError> {
  return useQuery<TaskDefinitionRevision[], ApiError>({
    queryKey: taskDefinitionQueryKeys.family(family),
    queryFn: () => taskDefinitionsApi.listRevisions(family),
  });
}

export function useRevision(
  family: string,
  revision: number,
  options: { enabled?: boolean } = {},
): UseQueryResult<TaskDefinitionDetail, ApiError> {
  return useQuery<TaskDefinitionDetail, ApiError>({
    queryKey: taskDefinitionQueryKeys.revision(family, revision),
    queryFn: () => taskDefinitionsApi.getRevision(family, revision),
    enabled: options.enabled ?? true,
  });
}

export function useDeployClusters(enabled: boolean): UseQueryResult<ClusterOption[], ApiError> {
  return useQuery<ClusterOption[], ApiError>({
    queryKey: taskDefinitionQueryKeys.clusters,
    queryFn: taskDefinitionsApi.listClusters,
    enabled,
  });
}

export function useRoleOptions(): UseQueryResult<RoleOption[], ApiError> {
  return useQuery<RoleOption[], ApiError>({
    queryKey: taskDefinitionQueryKeys.roles,
    queryFn: taskDefinitionsApi.listRoles,
  });
}

export function useEcrRepositoryOptions(
  enabled: boolean,
): UseQueryResult<EcrRepositoryOption[], ApiError> {
  return useQuery<EcrRepositoryOption[], ApiError>({
    queryKey: taskDefinitionQueryKeys.ecrRepositories,
    queryFn: taskDefinitionsApi.listEcrRepositories,
    enabled,
  });
}

export function useEcrImageTags(repositoryName: string): UseQueryResult<string[], ApiError> {
  return useQuery<string[], ApiError>({
    queryKey: taskDefinitionQueryKeys.ecrImageTags(repositoryName),
    queryFn: () => taskDefinitionsApi.listEcrImageTags(repositoryName),
    enabled: repositoryName !== '',
  });
}

export function useRegisterTaskDefinition(): UseMutationResult<
  TaskDefinitionDetail,
  ApiError,
  RegisterTaskDefinitionInput
> {
  const queryClient = useQueryClient();
  return useMutation<TaskDefinitionDetail, ApiError, RegisterTaskDefinitionInput>({
    mutationFn: taskDefinitionsApi.register,
    onSuccess: () => invalidateTaskDefinitions(queryClient),
  });
}

/** Creates ecsTaskExecutionRole; the role selects list it afterwards. */
export function useCreateDefaultExecutionRole(): UseMutationResult<RoleOption, ApiError, void> {
  const queryClient = useQueryClient();
  return useMutation<RoleOption, ApiError, void>({
    mutationFn: taskDefinitionsApi.createDefaultExecutionRole,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: taskDefinitionQueryKeys.roles }),
  });
}

export interface RevisionReference {
  family: string;
  revision: number;
}

export function useDeregisterRevision(): UseMutationResult<
  TaskDefinition,
  ApiError,
  RevisionReference
> {
  const queryClient = useQueryClient();
  return useMutation<TaskDefinition, ApiError, RevisionReference>({
    mutationFn: ({ family, revision }) => taskDefinitionsApi.deregister(family, revision),
    onSuccess: () => invalidateTaskDefinitions(queryClient),
  });
}

export function useDeleteRevision(): UseMutationResult<void, ApiError, RevisionReference> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, RevisionReference>({
    mutationFn: ({ family, revision }) => taskDefinitionsApi.deleteRevision(family, revision),
    onSuccess: () => invalidateTaskDefinitions(queryClient),
  });
}

export function useSetRevisionTags(
  family: string,
  revision: number,
): UseMutationResult<void, ApiError, Record<string, string>> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Record<string, string>>({
    mutationFn: (tags) => taskDefinitionsApi.setTags(family, revision, tags),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: taskDefinitionQueryKeys.revision(family, revision),
      }),
  });
}
