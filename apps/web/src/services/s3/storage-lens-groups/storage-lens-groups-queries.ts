import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { TagsChange } from '../s3-types';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import { storageLensGroupsApi } from './storage-lens-groups-api';
import type { GroupFilterChange, StorageLensGroup } from './storage-lens-groups-types';

const keys = {
  group: (name: string) => ['s3', 'storage-lens-groups', name] as const,
};

export function useStorageLensGroup(name: string) {
  return useQuery<StorageLensGroup, ApiError>({
    queryKey: keys.group(name),
    queryFn: () => storageLensGroupsApi.get(name),
  });
}

export function useCreateStorageLensGroup() {
  return useInvalidatingMutation(storageLensGroupsApi.create, []);
}

export function useUpdateStorageLensGroup(name: string) {
  return useInvalidatingMutation(
    (change: GroupFilterChange) => storageLensGroupsApi.update(name, change),
    [keys.group(name)],
  );
}

export function useSetStorageLensGroupTags(name: string) {
  return useInvalidatingMutation(
    (change: TagsChange) => storageLensGroupsApi.setTags(name, change),
    [keys.group(name)],
  );
}

export function useDeleteStorageLensGroup() {
  return useInvalidatingMutation(storageLensGroupsApi.delete, []);
}
