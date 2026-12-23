import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { repositoryApiPath } from '../ecr-api';
import { ecrQueryKeys } from '../ecr-queries';

const PREVIEW_IN_PROGRESS = 'IN_PROGRESS';
const PREVIEW_POLL_INTERVAL_MS = 1000;

export interface LifecyclePreviewImage {
  digest: string;
  tags: string[];
  pushedAt: string | null;
  action: string;
  rulePriority: number | null;
}

export interface LifecyclePreview {
  status: string;
  images: LifecyclePreviewImage[];
}

/** A save says what it was built from: the API refuses it when that is no longer the policy. */
export interface SaveLifecyclePolicyInput {
  policy: string | null;
  loaded: string | null;
}

export function lifecyclePolicyKey(repositoryName: string) {
  return [...ecrQueryKeys.repository(repositoryName), 'lifecycle-policy'] as const;
}

function previewKey(repositoryName: string) {
  return [...ecrQueryKeys.repository(repositoryName), 'lifecycle-preview'] as const;
}

function policyApiPath(repositoryName: string): string {
  return `${repositoryApiPath(repositoryName)}/lifecycle-policy`;
}

export function useLifecyclePolicy(
  repositoryName: string,
): UseQueryResult<string | null, ApiError> {
  return useQuery<string | null, ApiError>({
    queryKey: lifecyclePolicyKey(repositoryName),
    queryFn: async () =>
      (await request<{ policy: string | null }>(policyApiPath(repositoryName))).policy,
  });
}

/** Stores the policy text, or deletes the policy for null. */
export function useSaveLifecyclePolicy(
  repositoryName: string,
): UseMutationResult<void, ApiError, SaveLifecyclePolicyInput> {
  const queryClient = useQueryClient();
  const path = policyApiPath(repositoryName);
  return useMutation<void, ApiError, SaveLifecyclePolicyInput>({
    mutationFn: ({ policy, loaded }) =>
      policy === null
        ? request<void>(path, { method: 'DELETE', body: { loaded } })
        : request<void>(path, { method: 'PUT', body: { policy, loaded } }),
    // Also after a refusal: the page then shows the new policy
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: lifecyclePolicyKey(repositoryName) }),
  });
}

export function useStartLifecyclePreview(
  repositoryName: string,
): UseMutationResult<void, ApiError, void> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, void>({
    mutationFn: () => request<void>(`${policyApiPath(repositoryName)}/preview`, { method: 'POST' }),
    // Reset, not invalidated: the result of the last preview must not show as the new one
    onSuccess: () => queryClient.resetQueries({ queryKey: previewKey(repositoryName) }),
  });
}

export function useLifecyclePreview(
  repositoryName: string,
): UseQueryResult<LifecyclePreview | null, ApiError> {
  return useQuery<LifecyclePreview | null, ApiError>({
    queryKey: previewKey(repositoryName),
    queryFn: async () =>
      (
        await request<{ preview: LifecyclePreview | null }>(
          `${policyApiPath(repositoryName)}/preview`,
        )
      ).preview,
    refetchInterval: (query) =>
      query.state.data?.status === PREVIEW_IN_PROGRESS ? PREVIEW_POLL_INTERVAL_MS : false,
  });
}
