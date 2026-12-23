import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas, type Ec2QueryArea } from '../ec2-query-keys';
import type { Ec2Tag } from '../shared/ec2-shared-types';
import { tagsApi } from '../shared/tags-api';

const NAME_TAG_KEY = 'Name';
/** EC2 tag values can have up to 256 characters. */
export const MAX_NAME_LENGTH = 256;

/** The tag set with the Name tag set to name, or without it when name is empty. */
export function withNameTag(tags: readonly Ec2Tag[], name: string): Ec2Tag[] {
  const others = tags.filter((tag) => tag.key !== NAME_TAG_KEY);
  const trimmed = name.trim();
  return trimmed ? [...others, { key: NAME_TAG_KEY, value: trimmed }] : others;
}

export function validateNameTag(name: string): string | undefined {
  return name.trim().length > MAX_NAME_LENGTH
    ? `Names can have up to ${MAX_NAME_LENGTH} characters.`
    : undefined;
}

interface NameTagChange {
  resourceId: string;
  tags: readonly Ec2Tag[];
  name: string;
}

/** The inline Name edit of the lists: saves the Name tag and refreshes the area. */
export function useSaveNameTag(
  area: Ec2QueryArea,
): UseMutationResult<void, ApiError, NameTagChange> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, NameTagChange>({
    mutationFn: ({ resourceId, tags, name }) =>
      tagsApi.setTags(resourceId, withNameTag(tags, name), tags),
    onSuccess: (_result, { resourceId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ec2QueryKeys.tags(resourceId) }),
        invalidateEc2Areas(queryClient, [area]),
      ]),
  });
}
