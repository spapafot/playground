import {
  CopyImageCommand,
  CreateImageCommand,
  DeregisterImageCommand,
  DescribeImageAttributeCommand,
  DescribeImagesCommand,
  type DescribeImagesCommandInput,
  DisableImageCommand,
  DisableImageDeprecationCommand,
  type EC2Client,
  EnableImageCommand,
  EnableImageDeprecationCommand,
  type Image,
  type LaunchPermission,
  ModifyImageAttributeCommand,
  type TagSpecification,
  paginateDescribeImages,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../ec2-mappers.js';

/** "Owned by me", "Private images", "Public images" and "Disabled images". */
export const IMAGE_SCOPES = ['self', 'private', 'public', 'disabled'] as const;
export type ImageScope = (typeof IMAGE_SCOPES)[number];

const SCOPE_FILTERS: Readonly<Record<ImageScope, DescribeImagesCommandInput>> = {
  self: { Owners: ['self'] },
  private: { Filters: [{ Name: 'is-public', Values: ['false'] }] },
  public: { Filters: [{ Name: 'is-public', Values: ['true'] }] },
  disabled: {
    Owners: ['self'],
    IncludeDisabled: true,
    Filters: [{ Name: 'state', Values: ['disabled'] }],
  },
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

/** The launch permission group that makes an AMI public. */
const PUBLIC_GROUP = 'all';

export interface CreateImageInput {
  instanceId: string;
  name: string;
  description?: string;
  /** False lets EC2 reboot the instance first, the console's "Reboot instance". */
  noReboot: boolean;
  /** Applied to the image and its snapshots together. */
  tags: Ec2Tag[];
}

export interface CopyImageInput {
  name: string;
  description?: string;
  /** Copies the source AMI's tags to the copy. */
  copyTags: boolean;
  encrypted?: boolean;
  /** Applied to the copy and its snapshots together. */
  tags: Ec2Tag[];
}

/** Who may launch an AMI besides its owner. */
export interface LaunchPermissions {
  /** Every AWS account (the "all" group). */
  public: boolean;
  accountIds: string[];
}

export interface StoredLaunchPermissions extends LaunchPermissions {
  /** Organizations and organizational units; Playground shows them and leaves them as they are. */
  organizationArns: string[];
}

/** The outcome for one snapshot that DeregisterImage was asked to delete. */
export interface DeletedSnapshotResult {
  snapshotId: string;
  /** "success", or the reason the snapshot stayed. */
  returnCode: string;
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

function toTagSpecifications(tags: readonly Ec2Tag[]): TagSpecification[] | undefined {
  if (tags.length === 0) return undefined;
  const sdkTags = tags.map((tag) => ({ Key: tag.key, Value: tag.value }));
  return [
    { ResourceType: 'image', Tags: sdkTags },
    { ResourceType: 'snapshot', Tags: sdkTags },
  ];
}

export function toLaunchPermissions(
  permissions: readonly LaunchPermission[],
): StoredLaunchPermissions {
  return {
    public: permissions.some((permission) => permission.Group === PUBLIC_GROUP),
    accountIds: permissions.flatMap((permission) => (permission.UserId ? [permission.UserId] : [])),
    organizationArns: permissions.flatMap(
      (permission) => permission.OrganizationArn ?? permission.OrganizationalUnitArn ?? [],
    ),
  };
}

/** The Add and Remove lists that turn the permissions before the edit into the desired ones. */
export function diffLaunchPermissions(
  before: LaunchPermissions,
  desired: LaunchPermissions,
): { add: LaunchPermission[]; remove: LaunchPermission[] } {
  const currentAccounts = new Set(before.accountIds);
  const desiredAccounts = new Set(desired.accountIds);
  const add: LaunchPermission[] = [...desiredAccounts]
    .filter((accountId) => !currentAccounts.has(accountId))
    .map((accountId) => ({ UserId: accountId }));
  const remove: LaunchPermission[] = [...currentAccounts]
    .filter((accountId) => !desiredAccounts.has(accountId))
    .map((accountId) => ({ UserId: accountId }));
  if (desired.public && !before.public) add.push({ Group: PUBLIC_GROUP });
  if (!desired.public && before.public) remove.push({ Group: PUBLIC_GROUP });
  return { add, remove };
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

  /** Answers the new AMI's ID; the AMI stays pending for about a second in the emulator. */
  async function createImage(input: CreateImageInput): Promise<string> {
    const response = await getClient().send(
      new CreateImageCommand({
        InstanceId: input.instanceId,
        Name: input.name,
        Description: input.description,
        NoReboot: input.noReboot,
        TagSpecifications: toTagSpecifications(input.tags),
      }),
    );
    return response.ImageId ?? '';
  }

  /** Copies within the emulator's Region, the only one it has. Answers the copy's AMI ID. */
  async function copyImage(imageId: string, input: CopyImageInput): Promise<string> {
    const client = getClient();
    const response = await client.send(
      new CopyImageCommand({
        SourceImageId: imageId,
        SourceRegion: await client.config.region(),
        Name: input.name,
        Description: input.description,
        CopyImageTags: input.copyTags,
        // Like CopySnapshot, only true is sent; leaving it out keeps the source's encryption
        Encrypted: input.encrypted || undefined,
        TagSpecifications: toTagSpecifications(input.tags),
      }),
    );
    return response.ImageId ?? '';
  }

  /** Null takes the deprecation back. EC2 rounds the time to the minute. */
  async function setDeprecationTime(imageId: string, deprecateAt: string | null): Promise<void> {
    if (deprecateAt === null) {
      await getClient().send(new DisableImageDeprecationCommand({ ImageId: imageId }));
      return;
    }
    await getClient().send(
      new EnableImageDeprecationCommand({
        ImageId: imageId,
        DeprecateAt: new Date(deprecateAt),
      }),
    );
  }

  /**
   * A disabled AMI starts no instance and leaves the lists of its owner. EC2 also removes its
   * launch permissions, and enabling the AMI does not bring them back.
   */
  async function setEnabled(imageId: string, enabled: boolean): Promise<void> {
    if (enabled) await getClient().send(new EnableImageCommand({ ImageId: imageId }));
    else await getClient().send(new DisableImageCommand({ ImageId: imageId }));
  }

  /**
   * Deregisters the AMI and, when asked, deletes its snapshots in the same call. Answers the
   * result for each snapshot, so a snapshot that stayed can be reported.
   */
  async function deregisterImage(
    imageId: string,
    deleteSnapshots: boolean,
  ): Promise<DeletedSnapshotResult[]> {
    const response = await getClient().send(
      new DeregisterImageCommand({
        ImageId: imageId,
        DeleteAssociatedSnapshots: deleteSnapshots || undefined,
      }),
    );
    return (response.DeleteSnapshotResults ?? []).map((result) => ({
      snapshotId: result.SnapshotId ?? '',
      returnCode: result.ReturnCode ?? '',
    }));
  }

  async function getLaunchPermissions(imageId: string): Promise<StoredLaunchPermissions> {
    const response = await getClient().send(
      new DescribeImageAttributeCommand({ ImageId: imageId, Attribute: 'launchPermission' }),
    );
    return toLaunchPermissions(response.LaunchPermissions ?? []);
  }

  /**
   * Sends only what the user changed, compared with the permissions that the page showed: an
   * account that was added elsewhere since then stays, and one that was removed stays away.
   */
  async function setLaunchPermissions(
    imageId: string,
    desired: LaunchPermissions,
    loaded: LaunchPermissions,
  ): Promise<void> {
    const { add, remove } = diffLaunchPermissions(loaded, desired);
    if (add.length === 0 && remove.length === 0) return;
    await getClient().send(
      new ModifyImageAttributeCommand({
        ImageId: imageId,
        LaunchPermission: {
          Add: add.length > 0 ? add : undefined,
          Remove: remove.length > 0 ? remove : undefined,
        },
      }),
    );
  }

  return {
    listImages,
    getImage,
    createImage,
    copyImage,
    deregisterImage,
    setDeprecationTime,
    setEnabled,
    getLaunchPermissions,
    setLaunchPermissions,
  };
}

export type ImagesService = ReturnType<typeof createImagesService>;
