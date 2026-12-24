import {
  AttachVolumeCommand,
  CreateVolumeCommand,
  DescribeVolumesCommand,
  ModifyInstanceAttributeCommand,
  type VolumeAttachment,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  deleteTestVolumes,
  getSeedClient,
  launchTestInstance,
  TEST_ZONE,
  terminateTestInstance,
  waitFor,
} from '../volumes/ebs-live-helpers.js';

const NAME_PREFIX = 'lc-ec2-shared';
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const DEVICE = '/dev/sdf';

const app = liveApp();
const instanceIds: string[] = [];
let volumeId = '';

/** Undefined when the volume is gone. */
async function readAttachments(): Promise<VolumeAttachment[] | undefined> {
  const response = await getSeedClient().send(
    new DescribeVolumesCommand({ Filters: [{ Name: 'volume-id', Values: [volumeId] }] }),
  );
  return response.Volumes?.[0]?.Attachments;
}

function terminate(ids: string[]) {
  return app.request('/api/ec2/instances/terminate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ instanceIds: ids }),
  });
}

function setTerminationProtection(instanceId: string, enabled: boolean) {
  return getSeedClient().send(
    new ModifyInstanceAttributeCommand({
      InstanceId: instanceId,
      DisableApiTermination: { Value: enabled },
    }),
  );
}

describeLive('EC2 terminate with a Multi-Attach volume', () => {
  beforeAll(async () => {
    const client = getSeedClient();
    const volume = await client.send(
      new CreateVolumeCommand({
        AvailabilityZone: TEST_ZONE,
        Size: 8,
        VolumeType: 'io2',
        Iops: 100,
        MultiAttachEnabled: true,
      }),
    );
    volumeId = volume.VolumeId ?? '';
    for (let index = 0; index < 3; index += 1) {
      const instanceId = await launchTestInstance(uniqueName(NAME_PREFIX));
      instanceIds.push(instanceId);
      await client.send(
        new AttachVolumeCommand({ VolumeId: volumeId, InstanceId: instanceId, Device: DEVICE }),
      );
      await client.send(
        new ModifyInstanceAttributeCommand({
          InstanceId: instanceId,
          BlockDeviceMappings: [{ DeviceName: DEVICE, Ebs: { DeleteOnTermination: true } }],
        }),
      );
    }
    await waitFor(readAttachments, (attachments) => attachments?.length === instanceIds.length);
  }, 60_000);

  afterAll(async () => {
    for (const instanceId of instanceIds) await terminateTestInstance(instanceId);
    if (await readAttachments()) await deleteTestVolumes([volumeId]);
  }, 60_000);

  it('should delete the volume only with the last instances that use it', async () => {
    // Arrange
    const [first = '', ...rest] = instanceIds;
    await setTerminationProtection(first, true);

    // Act
    const refused = await terminate([first]);
    const afterRefusal = await readAttachments();
    await setTerminationProtection(first, false);
    const ended = await terminate([first]);
    const afterFirst = await readAttachments();
    await terminate(rest);
    const afterLast = await readAttachments();

    // Assert
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    expect(afterRefusal?.map((attachment) => attachment.DeleteOnTermination)).toEqual([
      true,
      true,
      true,
    ]);
    expect(ended.status).toBe(HTTP_NO_CONTENT);
    expect(afterFirst?.map((attachment) => attachment.InstanceId)).toEqual(rest);
    expect(afterLast).toBeUndefined();
  }, 60_000);
});
