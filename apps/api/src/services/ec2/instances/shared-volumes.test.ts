import {
  DescribeInstancesCommand,
  DescribeVolumesCommand,
  EC2Client,
  ModifyInstanceAttributeCommand,
  type VolumeAttachment,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { withSharedVolumesKept } from './shared-volumes.js';

const FIRST_ID = 'i-0000000000000000a';
const SECOND_ID = 'i-0000000000000000b';
const VOLUME_ID = 'vol-0000000000000000a';
const REFUSED = 'The instance may not be terminated.';

const ec2Mock = mockClient(EC2Client);
const client = new EC2Client({ region: 'us-east-1' });

function attachment(instanceId: string, deleteOnTermination = true): VolumeAttachment {
  return {
    VolumeId: VOLUME_ID,
    InstanceId: instanceId,
    Device: '/dev/sdf',
    DeleteOnTermination: deleteOnTermination,
  };
}

function givenVolume(attachments: VolumeAttachment[], otherState = 'running') {
  ec2Mock
    .on(DescribeVolumesCommand)
    .resolves({ Volumes: [{ VolumeId: VOLUME_ID, Attachments: attachments }] });
  ec2Mock.on(DescribeInstancesCommand).resolves({
    Reservations: [
      { Instances: [{ InstanceId: SECOND_ID, State: { Name: otherState as 'running' } }] },
    ],
  });
}

/** The value of DeleteOnTermination in each call, in order. */
function savedValues() {
  return ec2Mock
    .commandCalls(ModifyInstanceAttributeCommand)
    .map((call) => call.args[0].input.BlockDeviceMappings?.[0]?.Ebs?.DeleteOnTermination);
}

describe('withSharedVolumesKept', () => {
  beforeEach(() => {
    ec2Mock.reset();
    ec2Mock.on(ModifyInstanceAttributeCommand).resolves({});
  });

  it('should ask for no volumes when there are no instances to end', async () => {
    // Act
    const result = await withSharedVolumesKept(client, [], async () => 'done');

    // Assert
    expect(result).toBe('done');
    expect(ec2Mock.calls()).toHaveLength(0);
  });

  it('should turn DeleteOnTermination off before the end when another instance uses it', async () => {
    // Arrange
    givenVolume([attachment(FIRST_ID), attachment(SECOND_ID, false)]);
    const terminate = vi.fn(async () => savedValues());

    // Act
    const savedBefore = await withSharedVolumesKept(client, [FIRST_ID], terminate);

    // Assert
    expect(savedBefore).toEqual([false]);
    expect(savedValues()).toEqual([false]);
  });

  it('should count the instances that end together or have ended as gone', async () => {
    // Act
    givenVolume([attachment(FIRST_ID), attachment(SECOND_ID)]);
    await withSharedVolumesKept(client, [FIRST_ID, SECOND_ID], async () => undefined);
    givenVolume([attachment(FIRST_ID), attachment(SECOND_ID)], 'shutting-down');
    await withSharedVolumesKept(client, [FIRST_ID], async () => undefined);

    // Assert
    expect(savedValues()).toEqual([]);
  });

  it('should turn DeleteOnTermination on again when the instance may not end', async () => {
    // Arrange
    givenVolume([attachment(FIRST_ID), attachment(SECOND_ID)]);

    // Act
    const ended = withSharedVolumesKept(client, [FIRST_ID], () =>
      Promise.reject(new Error(REFUSED)),
    );

    // Assert
    await expect(ended).rejects.toThrow(new Error(REFUSED));
    expect(savedValues()).toEqual([false, true]);
  });

  it('should say so when DeleteOnTermination could not be turned on again', async () => {
    // Arrange
    givenVolume([attachment(FIRST_ID), attachment(SECOND_ID)]);
    ec2Mock.on(ModifyInstanceAttributeCommand).resolvesOnce({}).rejects(new Error('Gone'));

    // Act
    const ended = withSharedVolumesKept(client, [FIRST_ID], () =>
      Promise.reject(new Error(REFUSED)),
    );

    // Assert
    await expect(ended).rejects.toThrow(
      `${REFUSED} "Delete on termination" is now off for ${VOLUME_ID}, which other instances use.`,
    );
  });
});
