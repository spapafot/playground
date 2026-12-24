import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { TagsChange } from '../s3-types';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import type { DashboardSummary } from '../storage-lens/storage-lens-types';
import { tableDashboardsApi } from './table-dashboards-api';
import type { TableDashboard, TableDashboardChange } from './table-dashboards-types';

const keys = {
  list: ['s3', 'storage-lens-tables', 'list'] as const,
  dashboard: (name: string) => ['s3', 'storage-lens-tables', 'dashboard', name] as const,
};

export function useTableDashboards() {
  return useQuery<DashboardSummary[], ApiError>({
    queryKey: keys.list,
    queryFn: tableDashboardsApi.list,
  });
}

export function useTableDashboard(name: string) {
  return useQuery<TableDashboard, ApiError>({
    queryKey: keys.dashboard(name),
    queryFn: () => tableDashboardsApi.get(name),
  });
}

export function useCreateTableDashboard() {
  return useInvalidatingMutation(tableDashboardsApi.create, [keys.list]);
}

export function useUpdateTableDashboard(name: string) {
  return useInvalidatingMutation(
    (change: TableDashboardChange) => tableDashboardsApi.update(name, change),
    [keys.list, keys.dashboard(name)],
  );
}

export function useSetTableDashboardTags(name: string) {
  return useInvalidatingMutation(
    (change: TagsChange) => tableDashboardsApi.setTags(name, change),
    [keys.dashboard(name)],
  );
}

export function useDeleteTableDashboard() {
  return useInvalidatingMutation(tableDashboardsApi.delete, [keys.list]);
}
