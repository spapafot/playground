import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { PolicyInput } from '../shared/PolicyForm';
import { useInvalidatingMutation } from '../shared/use-invalidating-mutation';
import type { TagsChange } from '../s3-types';
import { accessPointsApi } from './access-points-api';
import type {
  AccessPointBucketType,
  AccessPointDetail,
  ScopeChange,
  AccessPointSummary,
} from './access-points-types';

const accessPointKeys = {
  lists: ['s3', 'access-points', 'list'] as const,
  list: (bucket: string) => ['s3', 'access-points', 'list', bucket] as const,
  detail: (name: string) => ['s3', 'access-points', 'detail', name] as const,
};

/** The access points of one bucket type, in the whole account or of one bucket. */
export function useAccessPoints(bucketType: AccessPointBucketType, bucket = '') {
  return useQuery<AccessPointSummary[], ApiError>({
    queryKey: accessPointKeys.list(bucket),
    queryFn: () => accessPointsApi.list(bucket || undefined),
    // S3 lists both kinds together; the console shows each kind on its own page
    select: (accessPoints) =>
      accessPoints.filter((accessPoint) => accessPoint.bucketType === bucketType),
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
    (input: PolicyInput) => accessPointsApi.putPolicy(name, input),
    [accessPointKeys.detail(name)],
  );
}

export function useDeleteAccessPointPolicy(name: string) {
  return useInvalidatingMutation<void>(
    () => accessPointsApi.deletePolicy(name),
    [accessPointKeys.detail(name)],
  );
}

export function usePutAccessPointScope(name: string) {
  return useInvalidatingMutation(
    (change: ScopeChange) => accessPointsApi.putScope(name, change),
    [accessPointKeys.detail(name)],
  );
}

export function useSetAccessPointTags(name: string) {
  return useInvalidatingMutation(
    (change: TagsChange) => accessPointsApi.setTags(name, change),
    [accessPointKeys.detail(name)],
  );
}
