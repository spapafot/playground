/** Mirrors of the DTOs of /api/ec2/images (apps/api/src/services/ec2/images/images-service.ts). */
import type { Ec2Tag } from '../shared/ec2-shared-types';

/** "Owned by me", "Private images", "Public images" or "Disabled images". */
export type ImageScope = 'self' | 'private' | 'public' | 'disabled';

export interface ImageBlockDevice {
  deviceName: string | null;
  snapshotId: string | null;
  volumeSizeGiB: number | null;
  volumeType: string | null;
  deleteOnTermination: boolean | null;
  encrypted: boolean | null;
  virtualName: string | null;
}

export interface ImageSummary {
  imageId: string;
  /** The AMI name. */
  name: string | null;
  /** The "Name" tag. */
  nameTag: string | null;
  description: string | null;
  ownerId: string | null;
  ownerAlias: string | null;
  imageLocation: string | null;
  public: boolean;
  state: string | null;
  creationDate: string | null;
  deprecationTime: string | null;
  /** "Windows" for Windows AMIs (EC2 writes "windows"), null otherwise. */
  platform: string | null;
  platformDetails: string | null;
  usageOperation: string | null;
  architecture: string | null;
  rootDeviceName: string | null;
  rootDeviceType: string | null;
  virtualizationType: string | null;
  hypervisor: string | null;
  bootMode: string | null;
  enaSupport: boolean;
  imageType: string | null;
  freeTierEligible: boolean;
  deregistrationProtection: string | null;
  imdsSupport: string | null;
  publicSsmParameterName: string | null;
  blockDevices: ImageBlockDevice[];
  tags: Ec2Tag[];
}

/** POST /api/ec2/images (CreateImage). */
export interface CreateImageInput {
  instanceId: string;
  name: string;
  description?: string;
  /** False lets EC2 reboot the instance first, the form's "Reboot instance". */
  noReboot: boolean;
  /** Applied to the image and its snapshots together. */
  tags: Ec2Tag[];
}

/** POST /api/ec2/images/:imageId/copy (CopyImage in the emulator's one Region). */
export interface CopyImageInput {
  name: string;
  description?: string;
  copyTags: boolean;
  encrypted?: boolean;
  tags: Ec2Tag[];
}

/** Who may launch an AMI besides its owner. */
export interface LaunchPermissions {
  /** Every AWS account. */
  public: boolean;
  accountIds: string[];
}

export interface StoredLaunchPermissions extends LaunchPermissions {
  /** Organizations and organizational units that may launch the AMI too; not editable here. */
  organizationArns: string[];
}

/** The new permissions and the ones the page showed: accounts added elsewhere since then stay. */
export interface LaunchPermissionsEdit extends LaunchPermissions {
  loaded: LaunchPermissions;
}

/** DeregisterImage's outcome for one snapshot it was asked to delete. */
export interface DeletedSnapshotResult {
  snapshotId: string;
  /** "success", or the reason the snapshot stayed. */
  returnCode: string;
}
