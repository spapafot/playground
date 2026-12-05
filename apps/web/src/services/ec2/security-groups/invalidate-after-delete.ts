import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '../../../api/queries';
import { ec2QueryKeys, type Ec2QueryArea } from '../ec2-query-keys';

/**
 * Refreshes an area after a delete, but not the deleted resources' own queries: a detail page or
 * split panel that is still mounted would refetch them and show "not found" before it closes.
 * extraAreas are refreshed whole, for example 'network' for the security group pickers.
 */
export async function invalidateAfterDelete(
  queryClient: QueryClient,
  area: Ec2QueryArea,
  deletedIds: readonly string[],
  extraAreas: readonly Ec2QueryArea[] = [],
): Promise<void> {
  const deleted = new Set(deletedIds);
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: ec2QueryKeys.area(area),
      predicate: ({ queryKey }) => !deleted.has(String(queryKey[2])),
    }),
    ...extraAreas.map((extraArea) =>
      queryClient.invalidateQueries({ queryKey: ec2QueryKeys.area(extraArea) }),
    ),
    queryClient.invalidateQueries({ queryKey: queryKeys.services }),
  ]);
}
