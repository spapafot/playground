/** Mirrors of the DTOs of /api/ec2/snapshots (apps/api/src/services/ec2/snapshots/snapshots-service.ts). */
import type { Ec2Tag } from '../shared/ec2-shared-types';

/** "Owned by me" or "Public snapshots" (Amazon's AMI snapshots in the emulator). */
export type SnapshotScope = 'self' | 'public';

export interface SnapshotSummary {
  snapshotId: string;
  name: string | null;
  description: string | null;
  volumeId: string | null;
  volumeSizeGiB: number | null;
  fullSnapshotSizeBytes: number | null;
  storageTier: string | null;
  state: string | null;
  stateMessage: string | null;
  /** "100%" as the API words it. */
  progress: string | null;
  startTime: string | null;
  completionTime: string | null;
  encrypted: boolean;
  kmsKeyId: string | null;
  ownerId: string | null;
  ownerAlias: string | null;
  availabilityZone: string | null;
  outpostArn: string | null;
  tags: Ec2Tag[];
}

interface SnapshotDetailsInput {
  description?: string;
  tags: Ec2Tag[];
}

export type CreateSnapshotInput =
  | (SnapshotDetailsInput & { resourceType: 'volume'; volumeId: string })
  | (SnapshotDetailsInput & {
      resourceType: 'instance';
      instanceId: string;
      excludeRootVolume?: boolean;
      copyTagsFromSource?: boolean;
    });

export interface CopySnapshotInput {
  description?: string;
  encrypted?: boolean;
  tags: Ec2Tag[];
}
