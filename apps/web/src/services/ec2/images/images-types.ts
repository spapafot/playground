/** Mirrors of the DTOs of /api/ec2/images (apps/api/src/services/ec2/images/images-service.ts). */
import type { Ec2Tag } from '../shared/ec2-shared-types';

/** "Owned by me" (always empty in the emulator) or "Public images". */
export type ImageScope = 'self' | 'public';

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
