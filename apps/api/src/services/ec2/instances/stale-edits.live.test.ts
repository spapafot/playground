import {
  CreatePlacementGroupCommand,
  CreateSecurityGroupCommand,
  DeletePlacementGroupCommand,
  DeleteSecurityGroupCommand,
  DescribeImagesCommand,
  DescribeInstancesCommand,
  DescribeVpcsCommand,
  EC2Client,
  type Instance,
  ModifyInstanceAttributeCommand,
  ModifyInstanceMetadataOptionsCommand,
  RunInstancesCommand,
} from '@aws-sdk/client-ec2';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { InstanceUserData } from './instances-service.js';

const NAME_PREFIX = 'lc-ec2-stale';
const HTTP_NO_CONTENT = 204;
const STATE_TIMEOUT_MS = 15_000;
const POLL_INTERVAL_MS = 250;
const PARTITION = 2;
/** A gzip header: user data that is not text. */
const BINARY_USER_DATA = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0xff, 0xfe]).toString('base64');

const app = liveApp();
const config = loadConfig();
const getClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-stale-edits-live',
  (base) => new EC2Client(base),
);
const placementGroupName = uniqueName(NAME_PREFIX);
const groupIds: string[] = [];
let instanceId = '';

function put(path: string, body: unknown) {
  return app.request(`/api/ec2/instances/${instanceId}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function describeInstance(): Promise<Instance | undefined> {
  const response = await getClient().send(
    new DescribeInstancesCommand({ InstanceIds: [instanceId] }),
  );
  return response.Reservations?.[0]?.Instances?.[0];
}

async function waitForState(state: string): Promise<void> {
  const deadline = Date.now() + STATE_TIMEOUT_MS;
  while ((await describeInstance())?.State?.Name !== state && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

function changeState(action: 'stop' | 'terminate') {
  return app.request(`/api/ec2/instances/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ instanceIds: [instanceId] }),
  });
}

describeLive('EC2 instance edits after a change by another client', () => {
  beforeAll(async () => {
    const client = getClient();
    const vpcs = await client.send(
      new DescribeVpcsCommand({ Filters: [{ Name: 'is-default', Values: ['true'] }] }),
    );
    for (let index = 0; index < 3; index += 1) {
      const group = await client.send(
        new CreateSecurityGroupCommand({
          GroupName: uniqueName(NAME_PREFIX),
          Description: 'Playground live test',
          VpcId: vpcs.Vpcs?.[0]?.VpcId,
        }),
      );
      groupIds.push(group.GroupId ?? '');
    }
    await client.send(
      new CreatePlacementGroupCommand({
        GroupName: placementGroupName,
        Strategy: 'partition',
        PartitionCount: 3,
      }),
    );
    const images = await client.send(
      new DescribeImagesCommand({
        Owners: ['amazon'],
        Filters: [
          { Name: 'name', Values: ['al2023-ami-2023*'] },
          { Name: 'architecture', Values: ['x86_64'] },
        ],
      }),
    );
    const run = await client.send(
      new RunInstancesCommand({
        ImageId: images.Images?.[0]?.ImageId,
        InstanceType: 'c5.large',
        MinCount: 1,
        MaxCount: 1,
        SecurityGroupIds: groupIds.slice(0, 1),
        Placement: { GroupName: placementGroupName, PartitionNumber: PARTITION },
        MetadataOptions: { HttpTokens: 'optional', HttpPutResponseHopLimit: 5 },
        UserData: BINARY_USER_DATA,
      }),
    );
    instanceId = run.Instances?.[0]?.InstanceId ?? '';
    await waitForState('running');
  }, 60_000);

  afterAll(async () => {
    await changeState('terminate');
    for (const groupId of groupIds) {
      await getClient().send(new DeleteSecurityGroupCommand({ GroupId: groupId }));
    }
    await getClient().send(new DeletePlacementGroupCommand({ GroupName: placementGroupName }));
  }, 60_000);

  it('should keep a security group that was added after the page loaded', async () => {
    // Arrange
    const [loaded = '', addedElsewhere = '', added = ''] = groupIds;
    await getClient().send(
      new ModifyInstanceAttributeCommand({
        InstanceId: instanceId,
        Groups: [loaded, addedElsewhere],
      }),
    );

    // Act
    const response = await put('/security-groups', {
      loadedGroupIds: [loaded],
      groupIds: [added],
    });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    const current = (await describeInstance())?.SecurityGroups?.map((group) => group.GroupId);
    expect(current?.sort()).toEqual([addedElsewhere, added].sort());
  });

  it('should not give back a security group that was removed after the page loaded', async () => {
    // Arrange
    const [kept = '', removedElsewhere = '', added = ''] = groupIds;
    await getClient().send(
      new ModifyInstanceAttributeCommand({ InstanceId: instanceId, Groups: [kept] }),
    );

    // Act
    const response = await put('/security-groups', {
      loadedGroupIds: [kept, removedElsewhere],
      groupIds: [kept, removedElsewhere, added],
    });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    const current = (await describeInstance())?.SecurityGroups?.map((group) => group.GroupId);
    expect(current?.sort()).toEqual([kept, added].sort());
  });

  it('should keep the metadata options that the user did not change', async () => {
    // Arrange
    await getClient().send(
      new ModifyInstanceMetadataOptionsCommand({
        InstanceId: instanceId,
        HttpPutResponseHopLimit: 7,
      }),
    );

    // Act
    const response = await put('/metadata-options', { instanceMetadataTags: 'enabled' });

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect((await describeInstance())?.MetadataOptions).toMatchObject({
      HttpTokens: 'optional',
      HttpPutResponseHopLimit: 7,
      InstanceMetadataTags: 'enabled',
    });
  });

  it('should keep the partition when only the tenancy changes, and report binary user data', async () => {
    // Arrange
    await changeState('stop');
    await waitForState('stopped');

    // Act
    const response = await put('/placement', { tenancy: 'dedicated' });
    const read = await app.request(`/api/ec2/instances/${instanceId}/user-data`);

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect((await describeInstance())?.Placement).toMatchObject({
      Tenancy: 'dedicated',
      GroupName: placementGroupName,
      PartitionNumber: PARTITION,
    });
    expect((await read.json()) as InstanceUserData).toEqual({ userData: '', isBinary: true });
  });
});
