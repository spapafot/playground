import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { functionApiPath } from '../lambda-api';
import { lambdaQueryKeys } from '../lambda-queries';
import { useFunctionMutation } from '../use-function-mutation';

export type TagMap = Record<string, string>;

export interface SaveTagsInput {
  tags: TagMap;
  /** The tags that the page was opened with. */
  loaded: TagMap;
}

export function useFunctionTags(functionName: string): UseQueryResult<TagMap, ApiError> {
  return useQuery<TagMap, ApiError>({
    queryKey: [...lambdaQueryKeys.functionScope(functionName), 'tags'],
    queryFn: async () =>
      (await request<{ tags: TagMap }>(`${functionApiPath(functionName)}/tags`)).tags,
  });
}

/** Saves what differs from the tags that the page was opened with. */
export function useSetFunctionTags(
  functionName: string,
): UseMutationResult<void, ApiError, SaveTagsInput> {
  return useFunctionMutation(functionName, (input: SaveTagsInput) =>
    request<void>(`${functionApiPath(functionName)}/tags`, { method: 'PUT', body: input }),
  );
}
