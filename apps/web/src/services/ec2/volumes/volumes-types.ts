/** Mirrors of the DTOs of /api/ec2/volumes (apps/api/src/services/ec2/volumes/volumes-service.ts). */
import type { Ec2Tag } from '../shared/ec2-shared-types';

export type VolumeTypeName = 'gp3' | 'gp2' | 'io1' | 'io2' | 'sc1' | 'st1' | 'standard';

export interface VolumeAttachmentSummary {
  instanceId: string;
  instanceName: string | null;
  /** "running", "terminated", ...; null when the instance is unknown. */
  instanceState: string | null;
  device: string | null;
  state: string | null;
  attachTime: string | null;
  deleteOnTermination: boolean;
  isRootDevice: boolean;
}

export interface VolumeStatusSummary {
  status: string | null;
  ioEnabled: string | null;
  ioPerformance: string | null;
}

export interface VolumeSummary {
  volumeId: string;
  name: string | null;
  volumeType: string | null;
  sizeGiB: number | null;
  iops: number | null;
  throughput: number | null;
  ownerId: string | null;
  snapshotId: string | null;
  sourceVolumeId: string | null;
  createTime: string | null;
  availabilityZone: string | null;
  availabilityZoneId: string | null;
  state: string | null;
  encrypted: boolean;
  kmsKeyId: string | null;
  fastRestored: boolean;
  multiAttachEnabled: boolean;
  managed: boolean;
  operatorPrincipal: string | null;
  volumeArn: string | null;
  attachments: VolumeAttachmentSummary[];
  status: VolumeStatusSummary | null;
  tags: Ec2Tag[];
}

export interface VolumeModificationSummary {
  volumeId: string;
  state: string | null;
  statusMessage: string | null;
  progress: number | null;
  startTime: string | null;
  endTime: string | null;
  originalVolumeType: string | null;
  targetVolumeType: string | null;
  originalSizeGiB: number | null;
  targetSizeGiB: number | null;
  originalIops: number | null;
  targetIops: number | null;
  originalThroughput: number | null;
  targetThroughput: number | null;
}

/** An instance a volume can be attached to or snapshotted with. */
export interface InstanceOption {
  instanceId: string;
  name: string | null;
  state: string | null;
  instanceType: string | null;
  availabilityZone: string | null;
  rootDeviceName: string | null;
  deviceNames: string[];
}

export interface CopyVolumeInput {
  volumeType: VolumeTypeName;
  sizeGiB: number;
  iops?: number;
  throughput?: number;
  encrypted?: boolean;
  multiAttachEnabled?: boolean;
  tags: Ec2Tag[];
}

export interface CreateVolumeInput extends CopyVolumeInput {
  /** An own snapshot whose data the volume starts with. */
  snapshotId?: string;
  availabilityZone: string;
}

export interface ModifyVolumeInput {
  volumeType?: VolumeTypeName;
  sizeGiB?: number;
  iops?: number;
  throughput?: number;
}
