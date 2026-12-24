import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas, type Ec2QueryArea } from '../ec2-query-keys';
import type { Ec2Tag } from './ec2-shared-types';
import { tagsApi } from './tags-api';

export function useEc2Tags(resourceId: string): UseQueryResult<Ec2Tag[], ApiError> {
  return useQuery<Ec2Tag[], ApiError>({
    queryKey: ec2QueryKeys.tags(resourceId),
    queryFn: () => tagsApi.getTags(resourceId),
  });
}

/** Refreshes a resource's tags and the areas whose lists or details show them. */
export function useRefreshEc2Tags(
  resourceId: string,
  invalidates: readonly Ec2QueryArea[],
): () => Promise<unknown> {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ec2QueryKeys.tags(resourceId) }),
      invalidateEc2Areas(queryClient, invalidates),
    ]);
}

/**
 * Saves the complete tag set of a resource. Pass the areas whose lists or details show its tags
 * (the Name column, a Tags tab) so they refresh, for example ['instances'], and as `loaded` the
 * tags that the form started from, so tags added elsewhere since then stay.
 */
export function useSetEc2Tags(
  resourceId: string,
  invalidates: readonly Ec2QueryArea[],
  loaded?: readonly Ec2Tag[],
): UseMutationResult<void, ApiError, readonly Ec2Tag[]> {
  const refresh = useRefreshEc2Tags(resourceId, invalidates);
  return useMutation<void, ApiError, readonly Ec2Tag[]>({
    mutationFn: (tags) => tagsApi.setTags(resourceId, tags, loaded),
    onSuccess: refresh,
  });
}
