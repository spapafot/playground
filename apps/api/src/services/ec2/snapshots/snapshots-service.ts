import {
  CopySnapshotCommand,
  CreateSnapshotCommand,
  CreateSnapshotsCommand,
  DeleteSnapshotCommand,
  DescribeSnapshotsCommand,
  type EC2Client,
  type Snapshot,
  type SnapshotInfo,
  paginateDescribeSnapshots,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../ec2-mappers.js';

/** "Owned by me" or "Public snapshots"; the emulator's public snapshots are Amazon's. */
export const SNAPSHOT_SCOPES = ['self', 'public'] as const;
export type SnapshotScope = (typeof SNAPSHOT_SCOPES)[number];

const OWNER_BY_SCOPE: Readonly<Record<SnapshotScope, string>> = {
  self: 'self',
  public: 'amazon',
};

export interface SnapshotSummary {
  snapshotId: string;
  /** The "Name" tag, or null. */
  name: string | null;
  description: string | null;
  volumeId: string | null;
  volumeSizeGiB: number | null;
  fullSnapshotSizeBytes: number | null;
  storageTier: string | null;
  /** pending, completed, error, recoverable, recovering. */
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

export interface CreateVolumeSnapshotInput extends SnapshotDetailsInput {
  resourceType: 'volume';
  volumeId: string;
}

export interface CreateInstanceSnapshotsInput extends SnapshotDetailsInput {
  resourceType: 'instance';
  instanceId: string;
  excludeRootVolume?: boolean;
  copyTagsFromSource?: boolean;
}

export type CreateSnapshotInput = CreateVolumeSnapshotInput | CreateInstanceSnapshotsInput;

export interface CopySnapshotInput {
  description?: string;
  encrypted?: boolean;
  tags: Ec2Tag[];
}

function emptyToNull(value: string | undefined): string | null {
  return value ? value : null;
}

export function toSnapshotSummary(snapshot: Snapshot | SnapshotInfo): SnapshotSummary {
  const full = snapshot as Snapshot;
  return {
    snapshotId: snapshot.SnapshotId ?? '',
    name: nameFromTags(snapshot.Tags),
    description: emptyToNull(snapshot.Description),
    volumeId: emptyToNull(snapshot.VolumeId),
    volumeSizeGiB: snapshot.VolumeSize ?? null,
    fullSnapshotSizeBytes: full.FullSnapshotSizeInBytes ?? null,
    storageTier: full.StorageTier ?? null,
    state: snapshot.State ?? null,
    stateMessage: emptyToNull(full.StateMessage),
    progress: emptyToNull(snapshot.Progress),
    startTime: toIsoTime(snapshot.StartTime),
    completionTime: toIsoTime(full.CompletionTime),
    encrypted: snapshot.Encrypted ?? false,
    kmsKeyId: emptyToNull(full.KmsKeyId),
    ownerId: emptyToNull(snapshot.OwnerId),
    ownerAlias: emptyToNull(full.OwnerAlias),
    availabilityZone: emptyToNull(full.AvailabilityZone),
    outpostArn: emptyToNull(snapshot.OutpostArn),
    tags: toTags(snapshot.Tags),
  };
}

function toSdkTagSpecifications(tags: readonly Ec2Tag[]) {
  if (tags.length === 0) return undefined;
  return [
    {
      ResourceType: 'snapshot' as const,
      Tags: tags.map((tag) => ({ Key: tag.key, Value: tag.value })),
    },
  ];
}

export function createSnapshotsService(getClient: () => EC2Client) {
  async function listSnapshots(scope: SnapshotScope): Promise<SnapshotSummary[]> {
    const snapshots: SnapshotSummary[] = [];
    const pages = paginateDescribeSnapshots(
      { client: getClient() },
      { OwnerIds: [OWNER_BY_SCOPE[scope]] },
    );
    for await (const page of pages) {
      snapshots.push(...(page.Snapshots ?? []).map(toSnapshotSummary));
    }
    return snapshots;
  }

  async function getSnapshot(snapshotId: string): Promise<SnapshotSummary> {
    const response = await getClient().send(
      new DescribeSnapshotsCommand({ SnapshotIds: [snapshotId] }),
    );
    const snapshot = response.Snapshots?.[0];
    if (!snapshot) {
      throw Object.assign(new Error(`The snapshot '${snapshotId}' does not exist.`), {
        name: 'InvalidSnapshot.NotFound',
        $metadata: { httpStatusCode: 400 },
      });
    }
    return toSnapshotSummary(snapshot);
  }

  /** One snapshot of a volume, or one per attached volume of an instance (CreateSnapshots). */
  async function createSnapshots(input: CreateSnapshotInput): Promise<SnapshotSummary[]> {
    const tagSpecifications = toSdkTagSpecifications(input.tags);
    if (input.resourceType === 'volume') {
      const response = await getClient().send(
        new CreateSnapshotCommand({
          VolumeId: input.volumeId,
          Description: input.description,
          TagSpecifications: tagSpecifications,
        }),
      );
      return [toSnapshotSummary(response)];
    }
    const response = await getClient().send(
      new CreateSnapshotsCommand({
        InstanceSpecification: {
          InstanceId: input.instanceId,
          ExcludeBootVolume: input.excludeRootVolume,
        },
        Description: input.description,
        TagSpecifications: tagSpecifications,
        CopyTagsFromSource: input.copyTagsFromSource ? 'volume' : undefined,
      }),
    );
    return (response.Snapshots ?? []).map(toSnapshotSummary);
  }

  /** Copies within the emulator's Region; the emulator has no other. */
  async function copySnapshot(snapshotId: string, input: CopySnapshotInput): Promise<string> {
    const client = getClient();
    const response = await client.send(
      new CopySnapshotCommand({
        SourceSnapshotId: snapshotId,
        SourceRegion: await client.config.region(),
        Description: input.description,
        // The emulator, like EC2, refuses Encrypted=false; only true may be sent
        Encrypted: input.encrypted || undefined,
        TagSpecifications: toSdkTagSpecifications(input.tags),
      }),
    );
    return response.SnapshotId ?? '';
  }

  async function deleteSnapshot(snapshotId: string): Promise<void> {
    await getClient().send(new DeleteSnapshotCommand({ SnapshotId: snapshotId }));
  }

  return { listSnapshots, getSnapshot, createSnapshots, copySnapshot, deleteSnapshot };
}

export type SnapshotsService = ReturnType<typeof createSnapshotsService>;
