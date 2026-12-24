import Button from '@cloudscape-design/components/button';
import { type ReactNode, useMemo } from 'react';

import type { ResourceQuery } from '../../../components/ResourceTable';
import { useVpcs } from '../../ec2/shared/network-queries';
import { setVpcFilter, useStoredVpcFilter } from './vpc-filter-store';

/** The VPC the lists show, or null for all. A stored VPC that no longer exists is ignored. */
export function useVpcFilter(): string | null {
  const storedVpcId = useStoredVpcFilter();
  const vpcs = useVpcs();
  const isGone = vpcs.data !== undefined && !vpcs.data.some((vpc) => vpc.vpcId === storedVpcId);
  return isGone ? null : storedVpcId;
}

interface VpcFilteredQuery<Item> {
  query: ResourceQuery<Item>;
  /** Says that rows are left out, for the description of the list. */
  notice: ReactNode;
}

/**
 * The part of a list that belongs to the VPC of "Filter by VPC". Pass a getVpcIds that keeps
 * its identity, because the rows are computed again when it changes.
 */
export function useVpcFilteredQuery<Item>(
  { data, error, isPending, isFetching, refetch }: ResourceQuery<Item>,
  getVpcIds: (item: Item) => ReadonlyArray<string | null>,
): VpcFilteredQuery<Item> {
  const vpcId = useVpcFilter();
  const filtered = useMemo(
    () => (vpcId === null ? data : data?.filter((item) => getVpcIds(item).includes(vpcId))),
    [data, getVpcIds, vpcId],
  );
  return {
    query: { data: filtered, error, isPending, isFetching, refetch },
    notice: vpcId !== null && (
      <span>
        {`Filtered by the VPC ${vpcId}. `}
        <Button variant="inline-link" onClick={() => setVpcFilter(null)}>
          Show all VPCs
        </Button>
      </span>
    ),
  };
}
