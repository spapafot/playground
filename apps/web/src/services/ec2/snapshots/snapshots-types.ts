/** Mirrors of the DTOs of /api/ec2/snapshots (apps/api/src/services/ec2/snapshots/snapshots-service.ts). */
import type { Ec2Tag } from '../shared/ec2-shared-types';
import type { VolumeTypeName } from '../volumes/volumes-types';

/** "Owned by me" or "Public snapshots" (Amazon's AMI snapshots in the emulator). */
export type SnapshotScope = 'self' | 'public';

export interface SnapshotTiering {
  /** For example archival-in-progress, archival-completed or temporary-restore-completed. */
  status: string | null;
  statusDetail: string | null;
  progress: number | null;
  startTime: string | null;
  archivalCompleteTime: string | null;
  /** When a temporary restore ends. */
  restoreExpiryTime: string | null;
}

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
  /** null for a snapshot that was never archived. */
  tiering: SnapshotTiering | null;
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

export interface CreateImageFromSnapshotInput {
  name: string;
  description?: string;
  architecture: 'x86_64' | 'arm64';
  rootDeviceName: string;
  bootMode?: 'legacy-bios' | 'uefi' | 'uefi-preferred';
  volumeType: VolumeTypeName;
  sizeGiB: number;
  iops?: number;
  throughput?: number;
  deleteOnTermination: boolean;
  tags: Ec2Tag[];
}

export interface SnapshotPermissions {
  /** Every AWS account can create volumes from the snapshot. */
  public: boolean;
  accountIds: string[];
}

/** What the user changed, compared with the permissions that the form loaded. */
export interface SnapshotPermissionChanges {
  public?: boolean;
  addedAccountIds: string[];
  removedAccountIds: string[];
}

export interface FastRestoreChanges {
  enabledZones: string[];
  disabledZones: string[];
}

export type SnapshotLockMode = 'governance' | 'compliance';

export interface SnapshotLock {
  /** governance, compliance, compliance-cooloff or expired. */
  state: string | null;
  durationDays: number | null;
  coolOffHours: number | null;
  coolOffExpiresOn: string | null;
  createdOn: string | null;
  durationStartTime: string | null;
  expiresOn: string | null;
}

/** Either durationDays or expirationDate. */
export interface LockSnapshotInput {
  mode: SnapshotLockMode;
  durationDays?: number;
  expirationDate?: string;
  coolOffHours?: number;
}

export interface FastSnapshotRestore {
  availabilityZone: string;
  /** enabling, optimizing, enabled, disabling or disabled. */
  state: string | null;
  stateTransitionReason: string | null;
  enabledTime: string | null;
}
