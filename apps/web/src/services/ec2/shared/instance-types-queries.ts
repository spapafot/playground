import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys } from '../ec2-query-keys';
import type { InstanceTypeList } from './ec2-shared-types';
import { instanceTypesApi } from './instance-types-api';

/**
 * The instance type catalog for the Instance types page and the launch form. It only changes
 * with the emulator build, so one load per page visit is enough.
 */
export function useInstanceTypes(): UseQueryResult<InstanceTypeList, ApiError> {
  return useQuery<InstanceTypeList, ApiError>({
    queryKey: ec2QueryKeys.instanceTypes,
    queryFn: instanceTypesApi.listInstanceTypes,
    staleTime: Number.POSITIVE_INFINITY,
  });
}
