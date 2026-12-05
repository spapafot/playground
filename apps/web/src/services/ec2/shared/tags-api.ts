import { request } from '../../../api/client';
import type { Ec2Tag } from './ec2-shared-types';

function tagsPath(resourceId: string): string {
  return `/ec2/tags/${encodeURIComponent(resourceId)}`;
}

/** Tags of any EC2 resource by its ID: instance, volume, security group, and so on. */
export const tagsApi = {
  getTags: async (resourceId: string): Promise<Ec2Tag[]> =>
    (await request<{ tags: Ec2Tag[] }>(tagsPath(resourceId))).tags,

  /** Replaces the whole tag set; an empty list removes every tag. */
  setTags: (resourceId: string, tags: readonly Ec2Tag[]): Promise<void> =>
    request<void>(tagsPath(resourceId), { method: 'PUT', body: { tags } }),
};
