import { request } from '../../../api/client';
import type { TagMap } from '../s3-types';
import type {
  AccessPointDetail,
  AccessPointScope,
  AccessPointSummary,
  CreateAccessPointInput,
} from './access-points-types';

const ACCESS_POINTS_PATH = '/s3/access-points';

function accessPointPath(name: string): string {
  return `${ACCESS_POINTS_PATH}/${encodeURIComponent(name)}`;
}

export const accessPointsApi = {
  list: async (bucket?: string) => {
    const query = bucket ? `?bucket=${encodeURIComponent(bucket)}` : '';
    const response = await request<{ accessPoints: AccessPointSummary[] }>(
      `${ACCESS_POINTS_PATH}${query}`,
    );
    return response.accessPoints;
  },
  get: async (name: string) =>
    (await request<{ accessPoint: AccessPointDetail }>(accessPointPath(name))).accessPoint,
  create: async (input: CreateAccessPointInput) =>
    (
      await request<{ accessPoint: AccessPointDetail }>(ACCESS_POINTS_PATH, {
        method: 'POST',
        body: input,
      })
    ).accessPoint,
  remove: (name: string) => request<void>(accessPointPath(name), { method: 'DELETE' }),
  putPolicy: (name: string, policy: string) =>
    request<void>(`${accessPointPath(name)}/policy`, { method: 'PUT', body: { policy } }),
  deletePolicy: (name: string) =>
    request<void>(`${accessPointPath(name)}/policy`, { method: 'DELETE' }),
  putScope: (name: string, scope: AccessPointScope) =>
    request<void>(`${accessPointPath(name)}/scope`, { method: 'PUT', body: scope }),
  setTags: (name: string, tags: TagMap) =>
    request<void>(`${accessPointPath(name)}/tags`, { method: 'PUT', body: { tags } }),
};
