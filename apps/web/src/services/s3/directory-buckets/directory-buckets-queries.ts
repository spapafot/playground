import { useQuery } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import type { TagMap, TagsChange } from '../s3-types';
import { toEncryptionInput, type EncryptionChoice } from '../shared/EncryptionFields';
import type { EncryptionChange, StoredEncryption } from '../shared/EncryptionSection';
import type { PolicyInput } from '../shared/PolicyForm';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import type { DirectoryLifecycleRule } from './lifecycle-rule-form';

export interface DirectoryBucketSummary {
  name: string;
  arn: string;
  region: string;
  availabilityZoneId: string;
  creationDate: string | null;
}

export interface DirectoryBucketDetail extends DirectoryBucketSummary {
  encryption: StoredEncryption;
  policy: string | null;
  tags: TagMap;
}

export interface CreateDirectoryBucketInput {
  baseName: string;
  availabilityZoneId: string;
  encryption: EncryptionChoice;
  tags?: TagMap;
}

const API_PATH = '/s3/directory-buckets';
const LIST_KEY = ['s3', 'directory-buckets', 'list'] as const;
const OBJECTS_KEY = ['s3', 'buckets'] as const;

function bucketApiPath(name: string): string {
  return `${API_PATH}/${encodeURIComponent(name)}`;
}

function detailKey(name: string) {
  return ['s3', 'directory-buckets', 'detail', name] as const;
}

function lifecycleKey(name: string) {
  return ['s3', 'directory-buckets', 'lifecycle', name] as const;
}

function metricsKey(name: string) {
  return ['s3', 'directory-buckets', 'metrics', name] as const;
}

export interface NewRequestMetricsFilter {
  name: string;
  /** The directory the filter counts requests in, or null for the whole bucket. */
  prefix: string | null;
}

export interface RequestMetricsFilter extends NewRequestMetricsFilter {
  /** Set by the AWS CLI or an SDK, which can limit a filter to one access point. */
  accessPointArn: string | null;
}

export function useDirectoryBuckets() {
  return useQuery<DirectoryBucketSummary[], ApiError>({
    queryKey: LIST_KEY,
    queryFn: async () => (await request<{ buckets: DirectoryBucketSummary[] }>(API_PATH)).buckets,
  });
}

export function useDirectoryBucket(name: string) {
  return useQuery<DirectoryBucketDetail, ApiError>({
    queryKey: detailKey(name),
    queryFn: async () =>
      (await request<{ bucket: DirectoryBucketDetail }>(bucketApiPath(name))).bucket,
  });
}

export function useCreateDirectoryBucket() {
  return useInvalidatingMutation(
    async ({ encryption, ...input }: CreateDirectoryBucketInput) =>
      (
        await request<{ bucket: DirectoryBucketDetail }>(API_PATH, {
          method: 'POST',
          body: { ...input, encryption: toEncryptionInput(encryption) },
        })
      ).bucket,
    [LIST_KEY],
  );
}

export function useDeleteDirectoryBucket() {
  return useInvalidatingMutation(
    (name: string) => request<void>(bucketApiPath(name), { method: 'DELETE' }),
    [LIST_KEY],
  );
}

export function useEmptyDirectoryBucket() {
  return useInvalidatingMutation(
    (name: string) =>
      request<{ deletedCount: number }>(`${bucketApiPath(name)}/empty`, { method: 'POST' }),
    [OBJECTS_KEY],
  );
}

export function useSetDirectoryBucketEncryption(name: string) {
  return useInvalidatingMutation(
    ({ loaded, ...encryption }: EncryptionChange) =>
      request<void>(`${bucketApiPath(name)}/encryption`, {
        method: 'PUT',
        body: { ...toEncryptionInput(encryption), loaded },
      }),
    [detailKey(name)],
  );
}

export function useSetDirectoryBucketTags(name: string) {
  return useInvalidatingMutation(
    (change: TagsChange) =>
      request<void>(`${bucketApiPath(name)}/tags`, { method: 'PUT', body: change }),
    [detailKey(name)],
  );
}

export function usePutDirectoryBucketPolicy(name: string) {
  return useInvalidatingMutation(
    (input: PolicyInput) =>
      request<void>(`${bucketApiPath(name)}/policy`, { method: 'PUT', body: input }),
    [detailKey(name)],
  );
}

export function useDirectoryLifecycleRules(name: string) {
  return useQuery<DirectoryLifecycleRule[], ApiError>({
    queryKey: lifecycleKey(name),
    queryFn: async () =>
      (await request<{ rules: DirectoryLifecycleRule[] }>(`${bucketApiPath(name)}/lifecycle`))
        .rules,
  });
}

/** The rules with their change, and as they were loaded. The API applies only the difference. */
export interface LifecycleRulesChange {
  rules: DirectoryLifecycleRule[];
  loaded: DirectoryLifecycleRule[];
}

export function useChangeDirectoryLifecycleRules(name: string) {
  return useInvalidatingMutation(
    (change: LifecycleRulesChange) =>
      request<void>(`${bucketApiPath(name)}/lifecycle`, { method: 'PUT', body: change }),
    [lifecycleKey(name)],
  );
}

export function useRequestMetricsFilters(name: string) {
  return useQuery<RequestMetricsFilter[], ApiError>({
    queryKey: metricsKey(name),
    queryFn: async () =>
      (await request<{ filters: RequestMetricsFilter[] }>(`${bucketApiPath(name)}/metrics`))
        .filters,
  });
}

export function useCreateRequestMetricsFilter(name: string) {
  return useInvalidatingMutation(
    ({ name: filterName, prefix }: NewRequestMetricsFilter) =>
      request<void>(`${bucketApiPath(name)}/metrics/${encodeURIComponent(filterName)}`, {
        method: 'PUT',
        body: { prefix },
      }),
    [metricsKey(name)],
  );
}

export function useDeleteRequestMetricsFilter(name: string) {
  return useInvalidatingMutation(
    (filterName: string) =>
      request<void>(`${bucketApiPath(name)}/metrics/${encodeURIComponent(filterName)}`, {
        method: 'DELETE',
      }),
    [metricsKey(name)],
  );
}

export function useDeleteDirectoryBucketPolicy(name: string) {
  return useInvalidatingMutation<void>(
    () => request<void>(`${bucketApiPath(name)}/policy`, { method: 'DELETE' }),
    [detailKey(name)],
  );
}
