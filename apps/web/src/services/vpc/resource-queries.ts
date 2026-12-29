import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import type { Ec2QueryArea } from '../ec2/ec2-query-keys';
import type { ResourceApi } from './resource-api';
import { useVpcDeletion, useVpcMutation } from './vpc-mutations';
import { type VpcQueryArea, vpcQueryKeys } from './vpc-query-keys';

const POLL_INTERVAL_MS = 1500;

interface ResourceQueriesOptions<Resource, CreateInput> {
  area: VpcQueryArea;
  api: ResourceApi<Resource, CreateInput>;
  /** Other areas that show these resources, refreshed after a create or a delete. */
  alsoChanges?: readonly VpcQueryArea[];
  alsoChangesEc2?: readonly Ec2QueryArea[];
  /** Whether the resource is still changing on its own; its queries poll until it is not. */
  isChanging?: (resource: Resource) => boolean;
}

interface ResourceQueries<Resource, CreateInput> {
  /** `enabled: false` waits, for a form that needs the list only for one choice. */
  useList: (options?: { enabled?: boolean }) => UseQueryResult<Resource[], ApiError>;
  useOne: (id: string) => UseQueryResult<Resource, ApiError>;
  useCreate: () => UseMutationResult<Resource, ApiError, CreateInput>;
  useDelete: () => UseMutationResult<void, ApiError, string>;
}

/** The hooks of an area whose calls come from createResourceApi. */
export function createResourceQueries<Resource, CreateInput>({
  area,
  api,
  alsoChanges = [],
  alsoChangesEc2 = [],
  isChanging = () => false,
}: ResourceQueriesOptions<Resource, CreateInput>): ResourceQueries<Resource, CreateInput> {
  return {
    useList: ({ enabled = true } = {}) =>
      useQuery<Resource[], ApiError>({
        queryKey: [...vpcQueryKeys.area(area), 'list'],
        queryFn: api.list,
        enabled,
        refetchInterval: ({ state }) => (state.data?.some(isChanging) ? POLL_INTERVAL_MS : false),
      }),
    useOne: (id) =>
      useQuery<Resource, ApiError>({
        queryKey: vpcQueryKeys.resource(area, id),
        queryFn: () => api.get(id),
        enabled: id !== '',
        refetchInterval: ({ state }) =>
          state.data !== undefined && isChanging(state.data) ? POLL_INTERVAL_MS : false,
      }),
    useCreate: () =>
      useVpcMutation(api.create, { vpc: [area, ...alsoChanges], ec2: alsoChangesEc2 }),
    useDelete: () => useVpcDeletion(api.delete, area, { vpc: alsoChanges, ec2: alsoChangesEc2 }),
  };
}
