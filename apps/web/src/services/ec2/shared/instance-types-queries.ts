import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys } from '../ec2-query-keys';
import type { InstanceTypeList, InstanceTypeSearch, InstanceTypeSummary } from './ec2-shared-types';
import { instanceTypesApi } from './instance-types-api';

const INSTANCE_TYPES_QUERY = {
  queryKey: ec2QueryKeys.instanceTypes,
  queryFn: instanceTypesApi.listInstanceTypes,
  staleTime: Number.POSITIVE_INFINITY,
};

/**
 * The instance type catalog for the Instance types page and the launch form. It only changes
 * with the emulator build, so one load per page visit is enough.
 */
export function useInstanceTypes(): UseQueryResult<InstanceTypeList, ApiError> {
  return useQuery<InstanceTypeList, ApiError>(INSTANCE_TYPES_QUERY);
}

/**
 * The current types of the catalog with these attributes. The search itself answers only names,
 * and some of the previous generation with them.
 */
export function useFindInstanceTypes(): UseMutationResult<
  InstanceTypeSummary[],
  ApiError,
  InstanceTypeSearch
> {
  const queryClient = useQueryClient();
  return useMutation<InstanceTypeSummary[], ApiError, InstanceTypeSearch>({
    mutationFn: async (search) => {
      const [names, { instanceTypes }] = await Promise.all([
        instanceTypesApi.findInstanceTypes(search),
        queryClient.ensureQueryData<InstanceTypeList, ApiError>(INSTANCE_TYPES_QUERY),
      ]);
      const found = new Set(names);
      return instanceTypes.filter((type) => type.currentGeneration && found.has(type.instanceType));
    },
  });
}
