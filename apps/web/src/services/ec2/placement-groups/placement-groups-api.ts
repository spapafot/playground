import { request } from '../../../api/client';
import type { CreatePlacementGroupInput, PlacementGroupSummary } from './placement-group-types';

const PLACEMENT_GROUPS_API_PATH = '/ec2/placement-groups';

export const placementGroupsApi = {
  listPlacementGroups: async (): Promise<PlacementGroupSummary[]> =>
    (await request<{ placementGroups: PlacementGroupSummary[] }>(PLACEMENT_GROUPS_API_PATH))
      .placementGroups,

  createPlacementGroup: async (
    input: CreatePlacementGroupInput,
  ): Promise<{ groupName: string; groupId: string }> =>
    (
      await request<{ placementGroup: { groupName: string; groupId: string } }>(
        PLACEMENT_GROUPS_API_PATH,
        { method: 'POST', body: input },
      )
    ).placementGroup,

  deletePlacementGroup: (groupName: string): Promise<void> =>
    request<void>(`${PLACEMENT_GROUPS_API_PATH}/${encodeURIComponent(groupName)}`, {
      method: 'DELETE',
    }),
};
