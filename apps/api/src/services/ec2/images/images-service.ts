import {
  DescribeImagesCommand,
  type DescribeImagesCommandInput,
  type EC2Client,
  type Image,
  paginateDescribeImages,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../ec2-mappers.js';

/** "Owned by me" or "Public images". */
export const IMAGE_SCOPES = ['self', 'public'] as const;
export type ImageScope = (typeof IMAGE_SCOPES)[number];

const SCOPE_FILTERS: Readonly<Record<ImageScope, DescribeImagesCommandInput>> = {
  self: { Owners: ['self'] },
  public: { Filters: [{ Name: 'is-public', Values: ['true'] }] },
};

export interface ImageBlockDevice {
  deviceName: string | null;
  snapshotId: string | null;
  volumeSizeGiB: number | null;
  volumeType: string | null;
  deleteOnTermination: boolean | null;
  encrypted: boolean | null;
  /** ephemeral0 and the like for instance store devices. */
  virtualName: string | null;
}

export interface ImageSummary {
  imageId: string;
  /** The AMI name. */
  name: string | null;
  /** The "Name" tag, which the console shows in its Name column. */
  nameTag: string | null;
  description: string | null;
  ownerId: string | null;
  ownerAlias: string | null;
  /** "amazon/<name>", the console's Source. */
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

function emptyToNull(value: string | undefined): string | null {
  return value ? value : null;
}

export function toImageSummary(image: Image): ImageSummary {
  return {
    imageId: image.ImageId ?? '',
    name: emptyToNull(image.Name),
    nameTag: nameFromTags(image.Tags),
    description: emptyToNull(image.Description),
    ownerId: emptyToNull(image.OwnerId),
    ownerAlias: emptyToNull(image.ImageOwnerAlias),
    imageLocation: emptyToNull(image.ImageLocation),
    public: image.Public ?? false,
    state: image.State ?? null,
    creationDate: emptyToNull(image.CreationDate),
    deprecationTime: emptyToNull(image.DeprecationTime),
    platform: image.Platform ?? null,
    platformDetails: emptyToNull(image.PlatformDetails),
    usageOperation: emptyToNull(image.UsageOperation),
    architecture: image.Architecture ?? null,
    rootDeviceName: emptyToNull(image.RootDeviceName),
    rootDeviceType: image.RootDeviceType ?? null,
    virtualizationType: image.VirtualizationType ?? null,
    hypervisor: image.Hypervisor ?? null,
    bootMode: image.BootMode ?? null,
    enaSupport: image.EnaSupport ?? false,
    imageType: image.ImageType ?? null,
    freeTierEligible: image.FreeTierEligible ?? false,
    deregistrationProtection: emptyToNull(image.DeregistrationProtection),
    imdsSupport: image.ImdsSupport ?? null,
    publicSsmParameterName: emptyToNull(image.PublicSsmParameterName),
    blockDevices: (image.BlockDeviceMappings ?? []).map((mapping) => ({
      deviceName: emptyToNull(mapping.DeviceName),
      snapshotId: emptyToNull(mapping.Ebs?.SnapshotId),
      volumeSizeGiB: mapping.Ebs?.VolumeSize ?? null,
      volumeType: mapping.Ebs?.VolumeType ?? null,
      deleteOnTermination: mapping.Ebs?.DeleteOnTermination ?? null,
      encrypted: mapping.Ebs?.Encrypted ?? null,
      virtualName: emptyToNull(mapping.VirtualName),
    })),
    tags: toTags(image.Tags),
  };
}

export function createImagesService(getClient: () => EC2Client) {
  async function listImages(scope: ImageScope): Promise<ImageSummary[]> {
    const images: ImageSummary[] = [];
    for await (const page of paginateDescribeImages(
      { client: getClient() },
      SCOPE_FILTERS[scope],
    )) {
      images.push(...(page.Images ?? []).map(toImageSummary));
    }
    return images;
  }

  async function getImage(imageId: string): Promise<ImageSummary> {
    const response = await getClient().send(new DescribeImagesCommand({ ImageIds: [imageId] }));
    const image = response.Images?.[0];
    if (!image) {
      throw Object.assign(new Error(`The image id '[${imageId}]' does not exist`), {
        name: 'InvalidAMIID.NotFound',
        $metadata: { httpStatusCode: 400 },
      });
    }
    return toImageSummary(image);
  }

  return { listImages, getImage };
}

export type ImagesService = ReturnType<typeof createImagesService>;
