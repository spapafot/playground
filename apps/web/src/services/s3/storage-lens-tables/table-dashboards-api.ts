import { request } from '../../../api/client';
import type { TagMap, TagsChange } from '../s3-types';
import type { DashboardSummary } from '../storage-lens/storage-lens-types';
import type {
  TableDashboard,
  TableDashboardChange,
  TableDashboardSettings,
} from './table-dashboards-types';

const TABLE_DASHBOARDS_PATH = '/s3/storage-lens-tables';

function dashboardPath(name: string): string {
  return `${TABLE_DASHBOARDS_PATH}/${encodeURIComponent(name)}`;
}

export const tableDashboardsApi = {
  list: async () =>
    (await request<{ dashboards: DashboardSummary[] }>(TABLE_DASHBOARDS_PATH)).dashboards,
  get: async (name: string) =>
    (await request<{ dashboard: TableDashboard }>(dashboardPath(name))).dashboard,
  create: (input: { name: string; settings: TableDashboardSettings; tags?: TagMap }) =>
    request<unknown>(TABLE_DASHBOARDS_PATH, { method: 'POST', body: input }),
  update: (name: string, change: TableDashboardChange) =>
    request<void>(dashboardPath(name), { method: 'PUT', body: change }),
  setTags: (name: string, change: TagsChange) =>
    request<void>(`${dashboardPath(name)}/tags`, { method: 'PUT', body: change }),
  delete: (name: string) => request<void>(dashboardPath(name), { method: 'DELETE' }),
};
