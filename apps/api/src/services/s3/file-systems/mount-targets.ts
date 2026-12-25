import {
  CreateMountTargetCommand,
  DeleteMountTargetCommand,
  GetMountTargetCommand,
  ListMountTargetsCommand,
  UpdateMountTargetCommand,
} from '@aws-sdk/client-s3files';
import { applyListEdit } from '../../shared/loaded-state.js';
import { collectPages } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';

export interface MountTarget {
  id: string;
  status: string;
  availabilityZoneId: string | null;
  vpcId: string | null;
  subnetId: string;
  ipAddress: string | null;
  networkInterfaceId: string | null;
  securityGroupIds: string[];
}

export interface CreateMountTargetInput {
  subnetId: string;
  /** The VPC's default group when left out. */
  securityGroupIds?: string[];
}

/** ListMountTargets leaves out the security groups, so each mount target is read on its own. */
export async function listMountTargets(
  context: S3AreaContext,
  fileSystemId: string,
): Promise<MountTarget[]> {
  const client = context.s3Files();
  const summaries = await collectPages(async (nextToken) => {
    const page = await client.send(new ListMountTargetsCommand({ fileSystemId, nextToken }));
    return { items: page.mountTargets, nextToken: page.nextToken };
  });
  return Promise.all(
    summaries.map(async ({ mountTargetId }) => {
      const mountTarget = await client.send(new GetMountTargetCommand({ mountTargetId }));
      return {
        id: mountTargetId ?? '',
        status: mountTarget.status ?? '',
        availabilityZoneId: mountTarget.availabilityZoneId ?? null,
        vpcId: mountTarget.vpcId ?? null,
        subnetId: mountTarget.subnetId ?? '',
        ipAddress: mountTarget.ipv4Address ?? mountTarget.ipv6Address ?? null,
        networkInterfaceId: mountTarget.networkInterfaceId ?? null,
        securityGroupIds: mountTarget.securityGroups ?? [],
      };
    }),
  );
}

export async function createMountTarget(
  context: S3AreaContext,
  fileSystemId: string,
  { subnetId, securityGroupIds = [] }: CreateMountTargetInput,
): Promise<{ id: string }> {
  const response = await context.s3Files().send(
    new CreateMountTargetCommand({
      fileSystemId,
      subnetId,
      securityGroups: securityGroupIds.length > 0 ? securityGroupIds : undefined,
    }),
  );
  return { id: response.mountTargetId ?? '' };
}

/**
 * S3 Files replaces the whole list, so a change is applied to a fresh read: `loaded` is the list
 * as the page last read it, and what the user neither added nor removed stays as it is now.
 */
export async function setMountTargetSecurityGroups(
  context: S3AreaContext,
  mountTargetId: string,
  desiredGroups: string[],
  loaded?: string[],
): Promise<void> {
  let securityGroups = desiredGroups;
  if (loaded) {
    const current = await context.s3Files().send(new GetMountTargetCommand({ mountTargetId }));
    securityGroups = applyListEdit(current.securityGroups ?? [], loaded, desiredGroups);
  }
  await context.s3Files().send(new UpdateMountTargetCommand({ mountTargetId, securityGroups }));
}

export async function deleteMountTarget(
  context: S3AreaContext,
  mountTargetId: string,
): Promise<void> {
  await context.s3Files().send(new DeleteMountTargetCommand({ mountTargetId }));
}
