import { queryOptions, useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { createResourceQueries } from '../resource-queries';
import { useVpcMutation } from '../vpc-mutations';
import { vpcQueryKeys } from '../vpc-query-keys';
import {
  type PrefixListAssociation,
  type PrefixListContents,
  type PrefixListEntry,
  prefixListsApi,
  type RestorePrefixListInput,
  type UpdatePrefixListInput,
} from './prefix-lists-api';

const AREA = 'prefix-lists';

export const {
  useList: usePrefixLists,
  useOne: usePrefixList,
  useCreate: useCreatePrefixList,
  useDelete: useDeletePrefixList,
} = createResourceQueries({
  area: AREA,
  api: prefixListsApi,
  isChanging: (list) => list.state?.endsWith('-in-progress') ?? false,
});

function contentsQuery(id: string, version?: number) {
  return queryOptions<PrefixListContents, ApiError>({
    queryKey: [...vpcQueryKeys.resource(AREA, id), 'entries', version ?? 'current'],
    queryFn: () => prefixListsApi.getContents(id, version),
  });
}

/** The current entries with their version, for a form that changes them. */
export function usePrefixListContents(id: string): UseQueryResult<PrefixListContents, ApiError> {
  return useQuery(contentsQuery(id));
}

/** The entries of a version, the current one by default. */
export function usePrefixListEntries(
  id: string,
  version?: number,
): UseQueryResult<PrefixListEntry[], ApiError> {
  return useQuery({ ...contentsQuery(id, version), select: ({ entries }) => entries });
}

export function usePrefixListAssociations(
  id: string,
): UseQueryResult<PrefixListAssociation[], ApiError> {
  return useQuery<PrefixListAssociation[], ApiError>({
    queryKey: [...vpcQueryKeys.resource(AREA, id), 'associations'],
    queryFn: () => prefixListsApi.listAssociations(id),
  });
}

export function useUpdatePrefixList(id: string) {
  return useVpcMutation<void, UpdatePrefixListInput>((input) => prefixListsApi.update(id, input), {
    vpc: [AREA],
  });
}

export function useResizePrefixList(id: string) {
  return useVpcMutation<void, number>((maxEntries) => prefixListsApi.resize(id, maxEntries), {
    vpc: [AREA],
  });
}

export function useRestorePrefixList(id: string) {
  return useVpcMutation<void, RestorePrefixListInput>(
    (input) => prefixListsApi.restore(id, input),
    {
      vpc: [AREA],
    },
  );
}
