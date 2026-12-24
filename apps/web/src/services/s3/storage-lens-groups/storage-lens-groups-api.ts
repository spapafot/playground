import { request } from '../../../api/client';
import type { TagMap, TagsChange } from '../s3-types';
import type { GroupFilter, GroupFilterChange, StorageLensGroup } from './storage-lens-groups-types';

const GROUPS_PATH = '/s3/storage-lens-groups';

function groupPath(name: string): string {
  return `${GROUPS_PATH}/${encodeURIComponent(name)}`;
}

export const storageLensGroupsApi = {
  get: async (name: string) => (await request<{ group: StorageLensGroup }>(groupPath(name))).group,
  create: (input: { name: string; filter: GroupFilter; tags?: TagMap }) =>
    request<unknown>(GROUPS_PATH, { method: 'POST', body: input }),
  update: (name: string, change: GroupFilterChange) =>
    request<void>(groupPath(name), { method: 'PUT', body: change }),
  setTags: (name: string, change: TagsChange) =>
    request<void>(`${groupPath(name)}/tags`, { method: 'PUT', body: change }),
  delete: (name: string) => request<void>(groupPath(name), { method: 'DELETE' }),
};
