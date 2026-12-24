import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { TagsChange } from '../s3-types';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import { storageLensApi } from './storage-lens-api';
import type { Dashboard, DashboardChange, DashboardSummary } from './storage-lens-types';

const keys = {
  list: ['s3', 'storage-lens', 'list'] as const,
  dashboard: (name: string) => ['s3', 'storage-lens', 'dashboard', name] as const,
};

export function useDashboards() {
  return useQuery<DashboardSummary[], ApiError>({
    queryKey: keys.list,
    queryFn: storageLensApi.list,
  });
}

export function useDashboard(name: string) {
  return useQuery<Dashboard, ApiError>({
    queryKey: keys.dashboard(name),
    queryFn: () => storageLensApi.get(name),
  });
}

export function useCreateDashboard() {
  return useInvalidatingMutation(storageLensApi.create, [keys.list]);
}

export function useUpdateDashboard(name: string) {
  return useInvalidatingMutation(
    (change: DashboardChange) => storageLensApi.update(name, change),
    [keys.list, keys.dashboard(name)],
  );
}

export function useSetDashboardTags(name: string) {
  return useInvalidatingMutation(
    (change: TagsChange) => storageLensApi.setTags(name, change),
    [keys.dashboard(name)],
  );
}

export function useDeleteDashboard() {
  return useInvalidatingMutation(storageLensApi.delete, [keys.list]);
}
