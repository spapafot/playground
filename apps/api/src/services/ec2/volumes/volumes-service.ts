import {
  AttachVolumeCommand,
  CopyVolumesCommand,
  CreateVolumeCommand,
  DeleteVolumeCommand,
  DescribeVolumeAttributeCommand,
  DescribeVolumesCommand,
  DetachVolumeCommand,
  type EC2Client,
  type Instance,
  ModifyVolumeAttributeCommand,
  ModifyVolumeCommand,
  type Volume,
  type VolumeAttachment,
  type VolumeModification,
  type VolumeStatusItem,
  type VolumeType,
  paginateDescribeInstances,
  paginateDescribeVolumeStatus,
  paginateDescribeVolumes,
  paginateDescribeVolumesModifications,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../ec2-mappers.js';
import type { VolumeTypeName } from './ebs-schemas.js';

/** The states an instance can have a volume attached or snapshotted in. */
const LIVE_INSTANCE_STATES = ['pending', 'running', 'stopping', 'stopped'];

export interface VolumeAttachmentSummary {
  instanceId: string;
  /** The instance's Name tag, or null. */
  instanceName: string | null;
  /** "running", "terminated", ...; null when DescribeInstances does not know the instance. */
  instanceState: string | null;
  device: string | null;
  /** attaching, attached, detaching, detached, busy. */
  state: string | null;
  attachTime: string | null;
  deleteOnTermination: boolean;
  /** The device is the instance's root device, which must not be detached while it runs. */
  isRootDevice: boolean;
}

export interface VolumeStatusSummary {
  /** ok, impaired, warning or insufficient-data. */
  status: string | null;
  /** The io-enabled check: passed or failed. */
  ioEnabled: string | null;
  /** The io-performance check: normal, degraded, severely-degraded, stalled or not-applicable. */
  ioPerformance: string | null;
}

export interface VolumeSummary {
  volumeId: string;
  /** The "Name" tag, or null. */
  name: string | null;
  volumeType: string | null;
  sizeGiB: number | null;
  iops: number | null;
  /** MiB/s; gp3 only. */
  throughput: number | null;
  ownerId: string | null;
  /** The source snapshot; the emulator answers "" for blank volumes, which becomes null. */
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
  /** From DescribeVolumeStatus; null while the volume has no status yet. */
  status: VolumeStatusSummary | null;
  tags: Ec2Tag[];
}

export interface VolumeModificationSummary {
  volumeId: string;
  /** modifying, optimizing, completed or failed. */
  state: string | null;
  statusMessage: string | null;
  /** 0 to 100. */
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

/** An instance a volume can be attached to, or snapshotted with CreateSnapshots. */
export interface InstanceOption {
  instanceId: string;
  name: string | null;
  state: string | null;
  instanceType: string | null;
  availabilityZone: string | null;
  rootDeviceName: string | null;
  /** The device names in use, so a form can suggest a free one. */
  deviceNames: string[];
}

export interface CreateVolumeInput {
  /** An own snapshot whose data the volume starts with. */
  snapshotId?: string;
  volumeType: VolumeTypeName;
  sizeGiB: number;
  iops?: number;
  throughput?: number;
  availabilityZone: string;
  encrypted?: boolean;
  multiAttachEnabled?: boolean;
  tags: Ec2Tag[];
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

export interface ModifyVolumeInput {
  volumeType?: VolumeTypeName;
  sizeGiB?: number;
  iops?: number;
  throughput?: number;
}

interface AttachedInstance {
  name: string | null;
  state: string | null;
  rootDeviceName: string | null;
}

function emptyToNull(value: string | undefined): string | null {
  return value ? value : null;
}

export function toVolumeStatusSummary(item: VolumeStatusItem): VolumeStatusSummary {
  const details = item.VolumeStatus?.Details ?? [];
  const detail = (name: string) => details.find((entry) => entry.Name === name)?.Status ?? null;
  return {
    status: item.VolumeStatus?.Status ?? null,
    ioEnabled: detail('io-enabled'),
    ioPerformance: detail('io-performance'),
  };
}

function toAttachmentSummary(
  attachment: VolumeAttachment,
  instances: ReadonlyMap<string, AttachedInstance>,
): VolumeAttachmentSummary {
  const instanceId = attachment.InstanceId ?? '';
  const instance = instances.get(instanceId);
  const device = attachment.Device ?? null;
  return {
    instanceId,
    instanceName: instance?.name ?? null,
    instanceState: instance?.state ?? null,
    device,
    state: attachment.State ?? null,
    attachTime: toIsoTime(attachment.AttachTime),
    deleteOnTermination: attachment.DeleteOnTermination ?? false,
    isRootDevice: device !== null && device === instance?.rootDeviceName,
  };
}

export function toVolumeSummary(
  volume: Volume,
  instances: ReadonlyMap<string, AttachedInstance> = new Map(),
  status: VolumeStatusSummary | null = null,
): VolumeSummary {
  return {
    volumeId: volume.VolumeId ?? '',
    name: nameFromTags(volume.Tags),
    volumeType: volume.VolumeType ?? null,
    sizeGiB: volume.Size ?? null,
    iops: volume.Iops ?? null,
    throughput: volume.Throughput ?? null,
    ownerId: volume.OwnerId ?? null,
    snapshotId: emptyToNull(volume.SnapshotId),
    sourceVolumeId: emptyToNull(volume.SourceVolumeId),
    createTime: toIsoTime(volume.CreateTime),
    availabilityZone: volume.AvailabilityZone ?? null,
    availabilityZoneId: volume.AvailabilityZoneId ?? null,
    state: volume.State ?? null,
    encrypted: volume.Encrypted ?? false,
    kmsKeyId: emptyToNull(volume.KmsKeyId),
    fastRestored: volume.FastRestored ?? false,
    multiAttachEnabled: volume.MultiAttachEnabled ?? false,
    managed: volume.Operator?.Managed ?? false,
    operatorPrincipal: emptyToNull(volume.Operator?.Principal),
    volumeArn: emptyToNull(volume.VolumeArn),
    attachments: (volume.Attachments ?? []).map((attachment) =>
      toAttachmentSummary(attachment, instances),
    ),
    status,
    tags: toTags(volume.Tags),
  };
}

export function toVolumeModificationSummary(
  modification: VolumeModification,
): VolumeModificationSummary {
  return {
    volumeId: modification.VolumeId ?? '',
    state: modification.ModificationState ?? null,
    statusMessage: emptyToNull(modification.StatusMessage),
    progress: modification.Progress ?? null,
    startTime: toIsoTime(modification.StartTime),
    endTime: toIsoTime(modification.EndTime),
    originalVolumeType: modification.OriginalVolumeType ?? null,
    targetVolumeType: modification.TargetVolumeType ?? null,
    originalSizeGiB: modification.OriginalSize ?? null,
    targetSizeGiB: modification.TargetSize ?? null,
    originalIops: modification.OriginalIops ?? null,
    targetIops: modification.TargetIops ?? null,
    originalThroughput: modification.OriginalThroughput ?? null,
    targetThroughput: modification.TargetThroughput ?? null,
  };
}

export function toInstanceOption(instance: Instance): InstanceOption {
  return {
    instanceId: instance.InstanceId ?? '',
    name: nameFromTags(instance.Tags),
    state: instance.State?.Name ?? null,
    instanceType: instance.InstanceType ?? null,
    availabilityZone: instance.Placement?.AvailabilityZone ?? null,
    rootDeviceName: instance.RootDeviceName ?? null,
    deviceNames: (instance.BlockDeviceMappings ?? [])
      .map((mapping) => mapping.DeviceName)
      .filter((deviceName): deviceName is string => Boolean(deviceName)),
  };
}

function toSdkTagSpecifications(tags: readonly Ec2Tag[]) {
  if (tags.length === 0) return undefined;
  return [
    {
      ResourceType: 'volume' as const,
      Tags: tags.map((tag) => ({ Key: tag.key, Value: tag.value })),
    },
  ];
}

export function createVolumesService(getClient: () => EC2Client) {
  /** Name, state and root device of every instance a volume is attached to. */
  async function describeAttachedInstances(
    volumes: readonly Volume[],
  ): Promise<Map<string, AttachedInstance>> {
    const instanceIds = [
      ...new Set(
        volumes.flatMap((volume) =>
          (volume.Attachments ?? []).map((attachment) => attachment.InstanceId ?? ''),
        ),
      ),
    ].filter(Boolean);
    const instances = new Map<string, AttachedInstance>();
    if (instanceIds.length === 0) return instances;
    // A filter, not InstanceIds: an unknown ID then drops out instead of failing the list
    const pages = paginateDescribeInstances(
      { client: getClient() },
      { Filters: [{ Name: 'instance-id', Values: instanceIds }] },
    );
    for await (const page of pages) {
      for (const instance of (page.Reservations ?? []).flatMap((item) => item.Instances ?? [])) {
        instances.set(instance.InstanceId ?? '', {
          name: nameFromTags(instance.Tags),
          state: instance.State?.Name ?? null,
          rootDeviceName: instance.RootDeviceName ?? null,
        });
      }
    }
    return instances;
  }

  async function describeStatuses(volumeIds?: string[]): Promise<Map<string, VolumeStatusSummary>> {
    const statuses = new Map<string, VolumeStatusSummary>();
    const pages = paginateDescribeVolumeStatus(
      { client: getClient() },
      volumeIds ? { VolumeIds: volumeIds } : {},
    );
    for await (const page of pages) {
      for (const item of page.VolumeStatuses ?? []) {
        statuses.set(item.VolumeId ?? '', toVolumeStatusSummary(item));
      }
    }
    return statuses;
  }

  async function summarize(
    volumes: readonly Volume[],
    volumeIds?: string[],
  ): Promise<VolumeSummary[]> {
    if (volumes.length === 0) return [];
    const [instances, statuses] = await Promise.all([
      describeAttachedInstances(volumes),
      describeStatuses(volumeIds),
    ]);
    return volumes.map((volume) =>
      toVolumeSummary(volume, instances, statuses.get(volume.VolumeId ?? '') ?? null),
    );
  }

  async function listVolumes(): Promise<VolumeSummary[]> {
    const volumes: Volume[] = [];
    for await (const page of paginateDescribeVolumes({ client: getClient() }, {})) {
      volumes.push(...(page.Volumes ?? []));
    }
    return summarize(volumes);
  }

  async function getVolume(volumeId: string): Promise<VolumeSummary> {
    const response = await getClient().send(new DescribeVolumesCommand({ VolumeIds: [volumeId] }));
    const [volume] = await summarize(response.Volumes ?? [], [volumeId]);
    if (!volume) {
      // DescribeVolumes answers InvalidVolume.NotFound itself; this covers an empty answer
      throw Object.assign(new Error(`The volume '${volumeId}' does not exist.`), {
        name: 'InvalidVolume.NotFound',
        $metadata: { httpStatusCode: 400 },
      });
    }
    return volume;
  }

  /**
   * The volume's modifications. A volume-id filter, because VolumeIds answers
   * InvalidVolumeModification.NotFound for a volume that was never modified.
   */
  async function listModifications(volumeId: string): Promise<VolumeModificationSummary[]> {
    const modifications: VolumeModificationSummary[] = [];
    const pages = paginateDescribeVolumesModifications(
      { client: getClient() },
      { Filters: [{ Name: 'volume-id', Values: [volumeId] }] },
    );
    for await (const page of pages) {
      modifications.push(...(page.VolumesModifications ?? []).map(toVolumeModificationSummary));
    }
    return modifications;
  }

  /** Instances that are not terminated, optionally in one zone, for the attach and snapshot forms. */
  async function listInstanceOptions(availabilityZone?: string): Promise<InstanceOption[]> {
    const filters = [{ Name: 'instance-state-name', Values: LIVE_INSTANCE_STATES }];
    if (availabilityZone) filters.push({ Name: 'availability-zone', Values: [availabilityZone] });
    const options: InstanceOption[] = [];
    for await (const page of paginateDescribeInstances(
      { client: getClient() },
      { Filters: filters },
    )) {
      options.push(
        ...(page.Reservations ?? [])
          .flatMap((reservation) => reservation.Instances ?? [])
          .map(toInstanceOption),
      );
    }
    return options;
  }

  async function createVolume(input: CreateVolumeInput): Promise<VolumeSummary> {
    const response = await getClient().send(
      new CreateVolumeCommand({
        SnapshotId: input.snapshotId,
        VolumeType: input.volumeType as VolumeType,
        Size: input.sizeGiB,
        Iops: input.iops,
        Throughput: input.throughput,
        AvailabilityZone: input.availabilityZone,
        Encrypted: input.encrypted,
        MultiAttachEnabled: input.multiAttachEnabled,
        TagSpecifications: toSdkTagSpecifications(input.tags),
      }),
    );
    return toVolumeSummary(response);
  }

  /** Copies a volume within its Availability Zone. The type is always sent: it defaults to gp2. */
  async function copyVolume(volumeId: string, input: CopyVolumeInput): Promise<VolumeSummary> {
    const response = await getClient().send(
      new CopyVolumesCommand({
        SourceVolumeId: volumeId,
        VolumeType: input.volumeType,
        Size: input.sizeGiB,
        Iops: input.iops,
        Throughput: input.throughput,
        Encrypted: input.encrypted || undefined,
        MultiAttachEnabled: input.multiAttachEnabled,
        TagSpecifications: toSdkTagSpecifications(input.tags),
      }),
    );
    return toVolumeSummary(response.Volumes?.[0] ?? {});
  }

  async function getAutoEnableIo(volumeId: string): Promise<boolean> {
    const response = await getClient().send(
      new DescribeVolumeAttributeCommand({ VolumeId: volumeId, Attribute: 'autoEnableIO' }),
    );
    return response.AutoEnableIO?.Value ?? false;
  }

  async function setAutoEnableIo(volumeId: string, enabled: boolean): Promise<void> {
    await getClient().send(
      new ModifyVolumeAttributeCommand({ VolumeId: volumeId, AutoEnableIO: { Value: enabled } }),
    );
  }

  async function modifyVolume(
    volumeId: string,
    input: ModifyVolumeInput,
  ): Promise<VolumeModificationSummary | null> {
    const response = await getClient().send(
      new ModifyVolumeCommand({
        VolumeId: volumeId,
        VolumeType: input.volumeType as VolumeType | undefined,
        Size: input.sizeGiB,
        Iops: input.iops,
        Throughput: input.throughput,
      }),
    );
    return response.VolumeModification
      ? toVolumeModificationSummary(response.VolumeModification)
      : null;
  }

  async function deleteVolume(volumeId: string): Promise<void> {
    await getClient().send(new DeleteVolumeCommand({ VolumeId: volumeId }));
  }

  async function attachVolume(volumeId: string, instanceId: string, device: string): Promise<void> {
    await getClient().send(
      new AttachVolumeCommand({ VolumeId: volumeId, InstanceId: instanceId, Device: device }),
    );
  }

  async function detachVolume(
    volumeId: string,
    options: { instanceId?: string; force?: boolean },
  ): Promise<void> {
    await getClient().send(
      new DetachVolumeCommand({
        VolumeId: volumeId,
        InstanceId: options.instanceId,
        Force: options.force,
      }),
    );
  }

  return {
    listVolumes,
    getVolume,
    listModifications,
    listInstanceOptions,
    createVolume,
    copyVolume,
    getAutoEnableIo,
    setAutoEnableIo,
    modifyVolume,
    deleteVolume,
    attachVolume,
    detachVolume,
  };
}

export type VolumesService = ReturnType<typeof createVolumesService>;
