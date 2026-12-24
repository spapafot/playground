import { request } from '../../../api/client';
import type { TagMap, TagsChange } from '../s3-types';
import type {
  Dashboard,
  DashboardChange,
  DashboardSettings,
  DashboardSummary,
} from './storage-lens-types';

const STORAGE_LENS_PATH = '/s3/storage-lens';

function dashboardPath(name: string): string {
  return `${STORAGE_LENS_PATH}/${encodeURIComponent(name)}`;
}

export const storageLensApi = {
  list: async () =>
    (await request<{ dashboards: DashboardSummary[] }>(STORAGE_LENS_PATH)).dashboards,
  get: async (name: string) =>
    (await request<{ dashboard: Dashboard }>(dashboardPath(name))).dashboard,
  create: (input: { name: string; settings: DashboardSettings; tags?: TagMap }) =>
    request<unknown>(STORAGE_LENS_PATH, { method: 'POST', body: input }),
  update: (name: string, change: DashboardChange) =>
    request<void>(dashboardPath(name), { method: 'PUT', body: change }),
  setTags: (name: string, change: TagsChange) =>
    request<void>(`${dashboardPath(name)}/tags`, { method: 'PUT', body: change }),
  delete: (name: string) => request<void>(dashboardPath(name), { method: 'DELETE' }),
};
