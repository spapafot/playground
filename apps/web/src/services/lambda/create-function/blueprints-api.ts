import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { lambdaQueryKeys } from '../lambda-queries';

export interface Blueprint {
  id: string;
  name: string;
  description: string;
  /** The source to choose in Add trigger; null when any event starts the sample. */
  triggerSource: string | null;
  node: string;
  python: string;
}

export function useBlueprints(): UseQueryResult<Blueprint[], ApiError> {
  return useQuery<Blueprint[], ApiError>({
    queryKey: [...lambdaQueryKeys.all, 'blueprints'],
    queryFn: async () =>
      (await request<{ blueprints: Blueprint[] }>('/lambda/blueprints')).blueprints,
    // The samples are part of the API's code
    staleTime: Infinity,
  });
}
