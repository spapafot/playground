import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { route53Api } from './route53-api';
import type { HostedZone } from './route53-types';

export const route53Keys = {
  hostedZones: ['route53', 'hosted-zones'] as const,
};

export function useHostedZones(): UseQueryResult<HostedZone[], ApiError> {
  return useQuery<HostedZone[], ApiError>({
    queryKey: route53Keys.hostedZones,
    queryFn: route53Api.listHostedZones,
  });
}
