import type { AutosuggestProps } from '@cloudscape-design/components/autosuggest';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { agentCoreKeys } from '../agentcore-queries';

interface CapacityReservation {
  capacityReservationId: string;
  name: string | null;
  instanceType: string | null;
  availabilityZone: string | null;
  state: string | null;
}

const ACTIVE_RESERVATION = 'active';

export type LaunchOptionsQuery = UseQueryResult<AutosuggestProps.Option[], ApiError>;

/** The lookups of the EC2 service, kept under AgentCore's own keys. */
export function useKeyPairOptions(): LaunchOptionsQuery {
  return useQuery<AutosuggestProps.Option[], ApiError>({
    queryKey: agentCoreKeys.keyPairs,
    queryFn: async () => {
      const { keyPairs } = await request<{ keyPairs: { keyName: string }[] }>('/ec2/key-pairs');
      return keyPairs.map(({ keyName }) => ({ value: keyName }));
    },
  });
}

export function useInstanceProfileOptions(): LaunchOptionsQuery {
  return useQuery<AutosuggestProps.Option[], ApiError>({
    queryKey: agentCoreKeys.instanceProfiles,
    queryFn: async () => {
      const { instanceProfiles } = await request<{
        instanceProfiles: { instanceProfileName: string; arn: string }[];
      }>('/ec2/instances/instance-profiles');
      return instanceProfiles.map(({ instanceProfileName, arn }) => ({
        value: arn,
        label: instanceProfileName,
        description: arn,
      }));
    },
  });
}

export function useCapacityReservationOptions(): LaunchOptionsQuery {
  return useQuery<AutosuggestProps.Option[], ApiError>({
    queryKey: agentCoreKeys.capacityReservations,
    queryFn: async () => {
      const { capacityReservations } = await request<{
        capacityReservations: CapacityReservation[];
      }>('/ec2/capacity-reservations');
      return capacityReservations
        .filter(({ state }) => state === ACTIVE_RESERVATION)
        .map(({ capacityReservationId, name, instanceType, availabilityZone }) => ({
          value: capacityReservationId,
          label: name ?? undefined,
          description: [instanceType, availabilityZone].filter(Boolean).join(', '),
        }));
    },
  });
}
