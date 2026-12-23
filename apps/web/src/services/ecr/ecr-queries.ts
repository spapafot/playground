import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ApiError } from '../../api/client';
import { queryKeys } from '../../api/queries';
import type { MetricSeries } from '../../components/MetricChart';
import {
  metricTimeWindow,
  type MetricTimeRangeId,
  type MetricTimeWindow,
} from '../../components/metric-time-range';
import { ecrApi } from './ecr-api';
import type {
  CreateRepositoryInput,
  DeleteImagesResult,
  ImageDetail,
  ImageSummary,
  RegistryInfo,
  RepositorySummary,
  UpdateRepositoryInput,
} from './ecr-types';

export const ecrQueryKeys = {
  all: ['ecr'] as const,
  registry: ['ecr', 'registry'] as const,
  /** Prefix of every repository query; exact for the list itself. */
  repositories: ['ecr', 'repositories'] as const,
  repository: (name: string) => ['ecr', 'repositories', name] as const,
  images: (name: string) => ['ecr', 'repositories', name, 'images'] as const,
  image: (name: string, digest: string) => ['ecr', 'repositories', name, 'images', digest] as const,
  policy: (name: string) => ['ecr', 'repositories', name, 'policy'] as const,
  tags: (name: string) => ['ecr', 'repositories', name, 'tags'] as const,
  scanSettings: (name: string) => ['ecr', 'repositories', name, 'scan-settings'] as const,
  pullCounts: (name: string, range: MetricTimeRangeId) =>
    ['ecr', 'repositories', name, 'pull-counts', range] as const,
};

export interface PullCounts {
  window: MetricTimeWindow;
  metrics: MetricSeries[];
}

export function useRegistry(): UseQueryResult<RegistryInfo, ApiError> {
  return useQuery<RegistryInfo, ApiError>({
    queryKey: ecrQueryKeys.registry,
    queryFn: ecrApi.getRegistry,
    staleTime: Infinity,
  });
}

export function useRepositories(): UseQueryResult<RepositorySummary[], ApiError> {
  return useQuery<RepositorySummary[], ApiError>({
    queryKey: ecrQueryKeys.repositories,
    queryFn: ecrApi.listRepositories,
  });
}

export function useRepository(name: string): UseQueryResult<RepositorySummary, ApiError> {
  return useQuery<RepositorySummary, ApiError>({
    queryKey: ecrQueryKeys.repository(name),
    queryFn: () => ecrApi.getRepository(name),
  });
}

export function useImages(name: string): UseQueryResult<ImageSummary[], ApiError> {
  return useQuery<ImageSummary[], ApiError>({
    queryKey: ecrQueryKeys.images(name),
    queryFn: () => ecrApi.listImages(name),
  });
}

export function useImage(name: string, digest: string): UseQueryResult<ImageDetail, ApiError> {
  return useQuery<ImageDetail, ApiError>({
    queryKey: ecrQueryKeys.image(name, digest),
    queryFn: () => ecrApi.getImage(name, digest),
  });
}

export function usePolicy(name: string): UseQueryResult<string | null, ApiError> {
  return useQuery<string | null, ApiError>({
    queryKey: ecrQueryKeys.policy(name),
    queryFn: () => ecrApi.getPolicy(name),
  });
}

export function useRepositoryTags(name: string): UseQueryResult<Record<string, string>, ApiError> {
  return useQuery<Record<string, string>, ApiError>({
    queryKey: ecrQueryKeys.tags(name),
    queryFn: () => ecrApi.getTags(name),
  });
}

export function usePullCounts(
  name: string,
  range: MetricTimeRangeId,
): UseQueryResult<PullCounts, ApiError> {
  return useQuery<PullCounts, ApiError>({
    queryKey: ecrQueryKeys.pullCounts(name, range),
    queryFn: async () => {
      const window = metricTimeWindow(range);
      return { window, metrics: await ecrApi.getPullCounts(name, window) };
    },
  });
}

export function useCreateRepository(): UseMutationResult<
  RepositorySummary,
  ApiError,
  CreateRepositoryInput
> {
  const queryClient = useQueryClient();
  return useMutation<RepositorySummary, ApiError, CreateRepositoryInput>({
    mutationFn: ecrApi.createRepository,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ecrQueryKeys.repositories, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useUpdateRepository(
  name: string,
): UseMutationResult<void, ApiError, UpdateRepositoryInput> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, UpdateRepositoryInput>({
    mutationFn: (input) => ecrApi.updateRepository(name, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ecrQueryKeys.repositories, exact: true }),
        queryClient.invalidateQueries({ queryKey: ecrQueryKeys.repository(name), exact: true }),
        queryClient.invalidateQueries({ queryKey: ecrQueryKeys.scanSettings(name) }),
      ]);
    },
  });
}

export function useDeleteRepository(): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: ecrApi.deleteRepository,
    onSuccess: async () => {
      // Exact match: refetching the deleted repository's own queries would show a 404 on its
      // page before it navigates away
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ecrQueryKeys.repositories, exact: true }),
        queryClient.invalidateQueries({ queryKey: queryKeys.services }),
      ]);
    },
  });
}

export function useDeleteImages(
  name: string,
): UseMutationResult<DeleteImagesResult, ApiError, string[]> {
  const queryClient = useQueryClient();
  return useMutation<DeleteImagesResult, ApiError, string[]>({
    mutationFn: (digests) => ecrApi.deleteImages(name, digests),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ecrQueryKeys.images(name), exact: true });
    },
  });
}

export function useSetPolicy(name: string): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn: (policy) => ecrApi.setPolicy(name, policy),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ecrQueryKeys.policy(name) });
    },
  });
}

export function useDeletePolicy(name: string): UseMutationResult<void, ApiError, void> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: () => ecrApi.deletePolicy(name),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ecrQueryKeys.policy(name) });
    },
  });
}

export function useSetRepositoryTags(
  name: string,
): UseMutationResult<void, ApiError, Record<string, string>> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, Record<string, string>>({
    mutationFn: (tags) => ecrApi.setTags(name, tags),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ecrQueryKeys.tags(name) });
    },
  });
}
