import {
  type EC2Client,
  ListImagesInRecycleBinCommand,
  ListSnapshotsInRecycleBinCommand,
  ListVolumesInRecycleBinCommand,
  RestoreImageFromRecycleBinCommand,
  RestoreSnapshotFromRecycleBinCommand,
  RestoreVolumeFromRecycleBinCommand,
} from '@aws-sdk/client-ec2';
import type { Ec2Context } from '../ec2-context.js';
import type { RecycleBinResourceType } from './retention-rules-service.js';

/** A deleted resource that a retention rule keeps. Its tags are only back after a restore. */
export interface RecycledResource {
  resourceId: string;
  resourceType: RecycleBinResourceType;
  /** The name of an AMI. */
  name: string | null;
  description: string | null;
  /** The volume of a snapshot. */
  volumeId: string | null;
  sizeGiB: number | null;
  enteredAt: string | null;
  /** When it is deleted for good. */
  exitsAt: string | null;
}

interface RecycledItem {
  Name?: string;
  Description?: string;
  VolumeId?: string;
  Size?: number;
  RecycleBinEnterTime?: Date;
  RecycleBinExitTime?: Date;
}

interface RecycledPage {
  items: Array<RecycledItem & { resourceId: string | undefined }>;
  nextToken: string | undefined;
}

type ReadPage = (client: EC2Client, nextToken: string | undefined) => Promise<RecycledPage>;

const READ_PAGE: Record<RecycleBinResourceType, ReadPage> = {
  EBS_SNAPSHOT: async (client, NextToken) => {
    const page = await client.send(new ListSnapshotsInRecycleBinCommand({ NextToken }));
    return {
      items: (page.Snapshots ?? []).map((item) => ({ ...item, resourceId: item.SnapshotId })),
      nextToken: page.NextToken,
    };
  },
  EC2_IMAGE: async (client, NextToken) => {
    const page = await client.send(new ListImagesInRecycleBinCommand({ NextToken }));
    return {
      items: (page.Images ?? []).map((item) => ({ ...item, resourceId: item.ImageId })),
      nextToken: page.NextToken,
    };
  },
  EBS_VOLUME: async (client, NextToken) => {
    const page = await client.send(new ListVolumesInRecycleBinCommand({ NextToken }));
    return {
      items: (page.Volumes ?? []).map(({ VolumeId: resourceId, ...item }) => ({
        ...item,
        resourceId,
      })),
      nextToken: page.NextToken,
    };
  },
};

export function createRecycledResourcesService({ ec2 }: Pick<Ec2Context, 'ec2'>) {
  async function listResources(resourceType: RecycleBinResourceType): Promise<RecycledResource[]> {
    const resources: RecycledResource[] = [];
    let nextToken: string | undefined;
    do {
      const page = await READ_PAGE[resourceType](ec2(), nextToken);
      resources.push(
        ...page.items.map((item) => ({
          resourceId: item.resourceId ?? '',
          resourceType,
          name: item.Name ?? null,
          description: item.Description || null,
          volumeId: item.VolumeId ?? null,
          sizeGiB: item.Size ?? null,
          enteredAt: item.RecycleBinEnterTime?.toISOString() ?? null,
          exitsAt: item.RecycleBinExitTime?.toISOString() ?? null,
        })),
      );
      nextToken = page.nextToken;
    } while (nextToken);
    return resources;
  }

  async function restoreResource(
    resourceType: RecycleBinResourceType,
    resourceId: string,
  ): Promise<void> {
    if (resourceType === 'EBS_SNAPSHOT') {
      await ec2().send(new RestoreSnapshotFromRecycleBinCommand({ SnapshotId: resourceId }));
    } else if (resourceType === 'EC2_IMAGE') {
      await ec2().send(new RestoreImageFromRecycleBinCommand({ ImageId: resourceId }));
    } else {
      await ec2().send(new RestoreVolumeFromRecycleBinCommand({ VolumeId: resourceId }));
    }
  }

  return { listResources, restoreResource };
}
