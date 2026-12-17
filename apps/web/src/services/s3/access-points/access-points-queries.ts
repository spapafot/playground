import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import type { TagMap } from '../s3-types';
import { accessPointsApi } from './access-points-api';
import type { AccessPointDetail, AccessPointSummary } from './access-points-types';

const accessPointKeys = {
  lists: ['s3', 'access-points', 'list'] as const,
  list: (bucket: string) => ['s3', 'access-points', 'list', bucket] as const,
  detail: (name: string) => ['s3', 'access-points', 'detail', name] as const,
};

/** Every access point of the account, or those of one bucket. */
export function useAccessPoints(bucket = '') {
  return useQuery<AccessPointSummary[], ApiError>({
    queryKey: accessPointKeys.list(bucket),
    queryFn: () => accessPointsApi.list(bucket || undefined),
  });
}

export function useAccessPoint(name: string) {
  return useQuery<AccessPointDetail, ApiError>({
    queryKey: accessPointKeys.detail(name),
    queryFn: () => accessPointsApi.get(name),
  });
}

export function useCreateAccessPoint() {
  return useInvalidatingMutation(accessPointsApi.create, [accessPointKeys.lists]);
}

export function useDeleteAccessPoint() {
  return useInvalidatingMutation(accessPointsApi.remove, [accessPointKeys.lists]);
}

export function usePutAccessPointPolicy(name: string) {
  return useInvalidatingMutation(
    (policy: string) => accessPointsApi.putPolicy(name, policy),
    [accessPointKeys.detail(name)],
  );
}

export function useDeleteAccessPointPolicy(name: string) {
  return useInvalidatingMutation<void>(
    () => accessPointsApi.deletePolicy(name),
    [accessPointKeys.detail(name)],
  );
}

export function useSetAccessPointTags(name: string) {
  return useInvalidatingMutation(
    (tags: TagMap) => accessPointsApi.setTags(name, tags),
    [accessPointKeys.detail(name)],
  );
}
