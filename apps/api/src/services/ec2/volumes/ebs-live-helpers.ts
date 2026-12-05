import {
  DeleteVolumeCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DetachVolumeCommand,
  EC2Client,
  RunInstancesCommand,
  TerminateInstancesCommand,
} from '@aws-sdk/client-ec2';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';

/** Every resource the EBS, images and settings live tests create starts with this. */
export const EBS_TEST_PREFIX = 'lc-ec2-ebs';
/** t3.micro is offered in us-east-1a and us-east-1b only. */
export const TEST_ZONE = 'us-east-1a';

const POLL_INTERVAL_MS = 200;
const POLL_TIMEOUT_MS = 15_000;
// The emulator applies a detach about 550 ms after the call
const DETACH_SETTLE_MS = 900;

const config = loadConfig();

/** A plain EC2 client for what the EBS endpoints do not cover: instances and cleanup. */
export const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-ebs-live-seed',
  (baseConfig) => new EC2Client(baseConfig),
);

const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Calls read until done returns true for its value, then answers the value. */
export async function waitFor<Value>(
  read: () => Promise<Value>,
  done: (value: Value) => boolean,
): Promise<Value> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  let value = await read();
  while (!done(value)) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting: ${JSON.stringify(value)}`);
    await sleep(POLL_INTERVAL_MS);
    value = await read();
  }
  return value;
}

async function al2023X86ImageId(): Promise<string> {
  const response = await getSeedClient().send(
    new DescribeImagesCommand({
      Owners: ['amazon'],
      Filters: [
        { Name: 'architecture', Values: ['x86_64'] },
        { Name: 'name', Values: ['al2023-ami-2023*'] },
      ],
    }),
  );
  const image = response.Images?.[0];
  if (!image?.ImageId) throw new Error('The emulator has no Amazon Linux 2023 x86_64 AMI.');
  return image.ImageId;
}

async function instanceState(instanceId: string) {
  const response = await getSeedClient().send(
    new DescribeInstancesCommand({ InstanceIds: [instanceId] }),
  );
  return response.Reservations?.[0]?.Instances?.[0];
}

/** Launches one t3.micro in TEST_ZONE and waits until it runs. */
export async function launchTestInstance(name: string): Promise<string> {
  const response = await getSeedClient().send(
    new RunInstancesCommand({
      ImageId: await al2023X86ImageId(),
      InstanceType: 't3.micro',
      MinCount: 1,
      MaxCount: 1,
      Placement: { AvailabilityZone: TEST_ZONE },
      TagSpecifications: [{ ResourceType: 'instance', Tags: [{ Key: 'Name', Value: name }] }],
    }),
  );
  const instanceId = response.Instances?.[0]?.InstanceId ?? '';
  await waitFor(
    () => instanceState(instanceId),
    (instance) => instance?.State?.Name === 'running',
  );
  return instanceId;
}

/**
 * Terminates the instance and deletes its DeleteOnTermination volumes, which the emulator leaves
 * in-use on the terminated instance.
 */
export async function terminateTestInstance(instanceId: string): Promise<void> {
  await getSeedClient().send(new TerminateInstancesCommand({ InstanceIds: [instanceId] }));
  const terminated = await waitFor(
    () => instanceState(instanceId),
    (instance) => instance?.State?.Name === 'terminated',
  );
  const volumeIds = (terminated?.BlockDeviceMappings ?? [])
    .filter((mapping) => mapping.Ebs?.DeleteOnTermination && mapping.Ebs.VolumeId)
    .map((mapping) => mapping.Ebs?.VolumeId ?? '');
  await deleteTestVolumes(volumeIds);
}

/** Force-detaches and deletes volumes, ignoring the ones already gone. */
export async function deleteTestVolumes(volumeIds: readonly string[]): Promise<void> {
  if (volumeIds.length === 0) return;
  for (const volumeId of volumeIds) {
    await getSeedClient()
      .send(new DetachVolumeCommand({ VolumeId: volumeId, Force: true }))
      .catch(() => undefined);
  }
  await sleep(DETACH_SETTLE_MS);
  for (const volumeId of volumeIds) {
    await getSeedClient()
      .send(new DeleteVolumeCommand({ VolumeId: volumeId }))
      .catch(() => undefined);
  }
}
