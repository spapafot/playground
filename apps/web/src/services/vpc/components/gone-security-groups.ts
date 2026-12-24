import { useSecurityGroupOptions } from '../../ec2/shared/network-queries';

/** Names the chosen groups that were deleted meanwhile: EC2 refuses a change that has one. */
export function useGoneSecurityGroupsWarning(
  vpcId: string | undefined,
  groupIds: readonly string[],
): string | undefined {
  const { data, isFetching } = useSecurityGroupOptions(vpcId);
  if (!data || isFetching) return undefined;
  const gone = groupIds.filter((id) => !data.some(({ groupId }) => groupId === id));
  if (gone.length === 0) return undefined;
  return gone.length === 1
    ? `${gone[0]} no longer exists. Remove it.`
    : `${gone.join(', ')} no longer exist. Remove them.`;
}
