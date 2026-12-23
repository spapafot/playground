import {
  CreatePlacementGroupCommand,
  DeletePlacementGroupCommand,
  DescribePlacementGroupsCommand,
  type EC2Client,
  type PlacementGroup,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, toTags } from '../ec2-mappers.js';
import { toTagSpecifications } from '../security-groups/network-security-helpers.js';

export type PlacementStrategy = 'cluster' | 'spread' | 'partition' | 'precision-time';

export interface PlacementGroupSummary {
  groupName: string;
  groupId: string;
  strategy: string | null;
  partitionCount: number | null;
  spreadLevel: string | null;
  /** The precision time group whose hardware a cluster group uses. */
  parentGroupId: string | null;
  state: string | null;
  groupArn: string | null;
  tags: Ec2Tag[];
}

export interface CreatePlacementGroupInput {
  groupName: string;
  strategy: PlacementStrategy;
  /** Spread only. */
  spreadLevel?: 'rack';
  /** Partition only, 1 to 7. */
  partitionCount?: number;
  /** Cluster only: the ID of a precision time group. */
  parentGroupId?: string;
  tags: Ec2Tag[];
}

export function toPlacementGroupSummary(group: PlacementGroup): PlacementGroupSummary {
  return {
    groupName: group.GroupName ?? '',
    groupId: group.GroupId ?? '',
    strategy: group.Strategy ?? null,
    partitionCount: group.PartitionCount ?? null,
    spreadLevel: group.SpreadLevel ?? null,
    parentGroupId: group.ParentGroupId ?? null,
    state: group.State ?? null,
    groupArn: group.GroupArn ?? null,
    tags: toTags(group.Tags),
  };
}

export function createPlacementGroupsService(getClient: () => EC2Client) {
  /** DescribePlacementGroups has no paging: it always returns every group. */
  async function listPlacementGroups(): Promise<PlacementGroupSummary[]> {
    const response = await getClient().send(new DescribePlacementGroupsCommand({}));
    return (response.PlacementGroups ?? []).map(toPlacementGroupSummary);
  }

  async function createPlacementGroup(
    input: CreatePlacementGroupInput,
  ): Promise<{ groupName: string; groupId: string }> {
    const response = await getClient().send(
      new CreatePlacementGroupCommand({
        GroupName: input.groupName,
        Strategy: input.strategy,
        SpreadLevel: input.strategy === 'spread' ? input.spreadLevel : undefined,
        PartitionCount: input.strategy === 'partition' ? input.partitionCount : undefined,
        ParentGroupId: input.strategy === 'cluster' ? input.parentGroupId : undefined,
        TagSpecifications: toTagSpecifications('placement-group', input.tags),
      }),
    );
    return {
      groupName: response.PlacementGroup?.GroupName ?? input.groupName,
      groupId: response.PlacementGroup?.GroupId ?? '',
    };
  }

  async function deletePlacementGroup(groupName: string): Promise<void> {
    await getClient().send(new DeletePlacementGroupCommand({ GroupName: groupName }));
  }

  return { listPlacementGroups, createPlacementGroup, deletePlacementGroup };
}

export type PlacementGroupsService = ReturnType<typeof createPlacementGroupsService>;
