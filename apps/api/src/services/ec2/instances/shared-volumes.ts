import {
  DescribeInstancesCommand,
  DescribeVolumesCommand,
  type EC2Client,
  ModifyInstanceAttributeCommand,
  type VolumeAttachment,
} from '@aws-sdk/client-ec2';

import { withReportedRollback } from '../../shared/reported-rollback.js';

const ENDED_STATES: ReadonlySet<string | undefined> = new Set(['shutting-down', 'terminated']);

/** The ones of `instanceIds` that are neither terminated nor on the way to it. */
export async function listLiveInstanceIds(
  client: EC2Client,
  instanceIds: readonly string[],
): Promise<ReadonlySet<string | undefined>> {
  if (instanceIds.length === 0) return new Set();
  const response = await client.send(
    new DescribeInstancesCommand({
      Filters: [{ Name: 'instance-id', Values: [...instanceIds] }],
    }),
  );
  return new Set(
    (response.Reservations ?? [])
      .flatMap((reservation) => reservation.Instances ?? [])
      .filter((instance) => !ENDED_STATES.has(instance.State?.Name))
      .map((instance) => instance.InstanceId),
  );
}

/** The attachments of `instanceIds` that would delete a volume which another live instance uses. */
async function listSharedAttachments(
  client: EC2Client,
  instanceIds: readonly string[],
): Promise<VolumeAttachment[]> {
  if (instanceIds.length === 0) return [];
  const response = await client.send(
    new DescribeVolumesCommand({
      Filters: [
        { Name: 'multi-attach-enabled', Values: ['true'] },
        { Name: 'attachment.instance-id', Values: [...instanceIds] },
      ],
    }),
  );
  const ending = new Set<string | undefined>(instanceIds);
  const volumes = (response.Volumes ?? []).map((volume) => volume.Attachments ?? []);
  const others = volumes.flat().flatMap((attachment) => attachment.InstanceId ?? []);
  const live = await listLiveInstanceIds(
    client,
    others.filter((instanceId) => !ending.has(instanceId)),
  );
  return volumes
    .filter((attachments) => attachments.some(({ InstanceId }) => live.has(InstanceId)))
    .flat()
    .filter((attachment) => ending.has(attachment.InstanceId) && attachment.DeleteOnTermination);
}

async function setDeleteOnTermination(
  client: EC2Client,
  attachment: VolumeAttachment,
  deleteOnTermination: boolean,
): Promise<void> {
  await client.send(
    new ModifyInstanceAttributeCommand({
      InstanceId: attachment.InstanceId,
      BlockDeviceMappings: [
        { DeviceName: attachment.Device, Ebs: { DeleteOnTermination: deleteOnTermination } },
      ],
    }),
  );
}

/**
 * Runs `terminate` for the instances without losing the Multi-Attach volumes that others still use.
 * AWS deletes such a volume only with the last instance that uses it, the emulator already with the
 * first one that has DeleteOnTermination on. So that is turned off before, and on again when
 * `terminate` fails.
 */
export async function withSharedVolumesKept<Result>(
  client: EC2Client,
  instanceIds: readonly string[],
  terminate: () => Promise<Result>,
): Promise<Result> {
  const attachments = await listSharedAttachments(client, instanceIds);
  const volumeIds = [...new Set(attachments.map((attachment) => attachment.VolumeId))];
  return withReportedRollback(
    `"Delete on termination" is now off for ${volumeIds.join(', ')}, which other instances use.`,
    async (onFailure) => {
      for (const attachment of attachments) {
        await setDeleteOnTermination(client, attachment, false);
        onFailure(() => setDeleteOnTermination(client, attachment, true));
      }
      return terminate();
    },
  );
}
