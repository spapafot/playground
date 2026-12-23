import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { ApiError } from '../../api/client';
import { type Ec2QueryArea, invalidateEc2Areas } from '../ec2/ec2-query-keys';
import { invalidateAfterDelete, invalidateVpcAreas, type VpcQueryArea } from './vpc-query-keys';

interface RefreshedAreas {
  /** The VPC areas that show the change. */
  vpc: readonly VpcQueryArea[];
  /** EC2 pages that show it too, such as Elastic IPs and Network interfaces. */
  ec2?: readonly Ec2QueryArea[];
}

/** A change that refreshes the areas showing it, after a failure too when it may be half done. */
export function useVpcMutation<Result, Variables>(
  mutationFn: (variables: Variables) => Promise<Result>,
  { vpc, ec2 = [] }: RefreshedAreas,
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: async () => {
      await Promise.all([
        invalidateVpcAreas(queryClient, vpc),
        ...(ec2.length > 0 ? [invalidateEc2Areas(queryClient, ec2)] : []),
      ]);
    },
  });
}

/** A delete by ID. The deleted resource's own queries go away with its page. */
export function useVpcDeletion(
  mutationFn: (id: string) => Promise<void>,
  area: VpcQueryArea,
  { vpc, ec2 = [] }: RefreshedAreas,
): UseMutationResult<void, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string>({
    mutationFn,
    onSuccess: async (_result, id) => {
      await Promise.all([
        invalidateAfterDelete(queryClient, area, [id], vpc),
        ...(ec2.length > 0 ? [invalidateEc2Areas(queryClient, ec2)] : []),
      ]);
    },
    // The resource can be gone or in use since the list was loaded
    onError: () => invalidateVpcAreas(queryClient, [area, ...vpc]),
  });
}
