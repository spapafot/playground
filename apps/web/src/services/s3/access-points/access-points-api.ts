import { request } from '../../../api/client';
import type { TagsChange } from '../s3-types';
import type { PolicyInput } from '../shared/PolicyForm';
import type {
  AccessPointDetail,
  ScopeChange,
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
  putPolicy: (name: string, input: PolicyInput) =>
    request<void>(`${accessPointPath(name)}/policy`, { method: 'PUT', body: input }),
  deletePolicy: (name: string) =>
    request<void>(`${accessPointPath(name)}/policy`, { method: 'DELETE' }),
  putScope: (name: string, change: ScopeChange) =>
    request<void>(`${accessPointPath(name)}/scope`, { method: 'PUT', body: change }),
  setTags: (name: string, change: TagsChange) =>
    request<void>(`${accessPointPath(name)}/tags`, { method: 'PUT', body: change }),
};
