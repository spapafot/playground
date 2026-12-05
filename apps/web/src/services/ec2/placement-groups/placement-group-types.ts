/** Mirrors of the DTOs of /api/ec2/placement-groups. */
import type { Ec2Tag } from '../shared/ec2-shared-types';

export type PlacementStrategy = 'cluster' | 'spread' | 'partition';

export interface PlacementGroupSummary {
  groupName: string;
  groupId: string;
  strategy: string | null;
  partitionCount: number | null;
  spreadLevel: string | null;
  state: string | null;
  groupArn: string | null;
  tags: Ec2Tag[];
}

export interface CreatePlacementGroupInput {
  groupName: string;
  strategy: PlacementStrategy;
  spreadLevel?: 'rack';
  partitionCount?: number;
  tags: Ec2Tag[];
}
