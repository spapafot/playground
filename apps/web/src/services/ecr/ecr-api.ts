import { request } from '../../api/client';
import type { MetricSeries } from '../../components/MetricChart';
import type { MetricTimeWindow } from '../../components/metric-time-range';
import type {
  CreateRepositoryInput,
  DeleteImagesResult,
  ImageDetail,
  ImageSummary,
  RegistryInfo,
  RepositorySummary,
  SavePolicyInput,
  UpdateRepositoryInput,
} from './ecr-types';

/** API paths address a repository by its URL-encoded name, which can hold "/". */
export function repositoryApiPath(name: string): string {
  return `/ecr/repositories/${encodeURIComponent(name)}`;
}

export const ecrApi = {
  getRegistry: async (): Promise<RegistryInfo> => {
    const body = await request<{ registry: RegistryInfo }>('/ecr/registry');
    return body.registry;
  },

  listRepositories: async (): Promise<RepositorySummary[]> => {
    const body = await request<{ repositories: RepositorySummary[] }>('/ecr/repositories');
    return body.repositories;
  },

  getRepository: async (name: string): Promise<RepositorySummary> => {
    const body = await request<{ repository: RepositorySummary }>(repositoryApiPath(name));
    return body.repository;
  },

  createRepository: async (input: CreateRepositoryInput): Promise<RepositorySummary> => {
    const body = await request<{ repository: RepositorySummary }>('/ecr/repositories', {
      method: 'POST',
      body: input,
    });
    return body.repository;
  },

  updateRepository: (name: string, input: UpdateRepositoryInput): Promise<void> =>
    request<void>(repositoryApiPath(name), { method: 'PATCH', body: input }),

  deleteRepository: (name: string): Promise<void> =>
    request<void>(repositoryApiPath(name), { method: 'DELETE' }),

  listImages: async (name: string): Promise<ImageSummary[]> => {
    const body = await request<{ images: ImageSummary[] }>(`${repositoryApiPath(name)}/images`);
    return body.images;
  },

  getImage: async (name: string, digest: string): Promise<ImageDetail> => {
    const body = await request<{ image: ImageDetail }>(
      `${repositoryApiPath(name)}/images/${encodeURIComponent(digest)}`,
    );
    return body.image;
  },

  deleteImages: (name: string, digests: string[]): Promise<DeleteImagesResult> =>
    request<DeleteImagesResult>(`${repositoryApiPath(name)}/images/batch-delete`, {
      method: 'POST',
      body: { digests },
    }),

  getPolicy: async (name: string): Promise<string | null> => {
    const body = await request<{ policy: string | null }>(`${repositoryApiPath(name)}/policy`);
    return body.policy;
  },

  /** Stores the policy text, or deletes the policy for null. */
  savePolicy: (name: string, { policy, loaded }: SavePolicyInput): Promise<void> => {
    const path = `${repositoryApiPath(name)}/policy`;
    return policy === null
      ? request<void>(path, { method: 'DELETE', body: { loaded } })
      : request<void>(path, { method: 'PUT', body: { policy, loaded } });
  },

  getTags: async (name: string): Promise<Record<string, string>> => {
    const body = await request<{ tags: Record<string, string> }>(`${repositoryApiPath(name)}/tags`);
    return body.tags;
  },

  /** Replaces the whole tag set; an empty object removes every tag. */
  setTags: (name: string, tags: Record<string, string>): Promise<void> =>
    request<void>(`${repositoryApiPath(name)}/tags`, { method: 'PUT', body: { tags } }),

  getPullCounts: async (name: string, window: MetricTimeWindow): Promise<MetricSeries[]> => {
    const query = new URLSearchParams({
      startTime: String(window.startTime.getTime()),
      endTime: String(window.endTime.getTime()),
      period: String(window.period),
    });
    const body = await request<{ metrics: MetricSeries[] }>(
      `${repositoryApiPath(name)}/pull-counts?${query.toString()}`,
    );
    return body.metrics;
  },
};
