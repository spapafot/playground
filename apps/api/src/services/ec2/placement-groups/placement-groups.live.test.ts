import { DeletePlacementGroupCommand, EC2Client } from '@aws-sdk/client-ec2';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { PlacementGroupSummary } from './placement-groups-service.js';

const NAME_PREFIX = 'lc-ec2-net-pg';
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const app = liveApp();
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'ec2-placement-groups-live',
  (baseConfig) => new EC2Client(baseConfig),
);
const createdNames = new Set<string>();

function send(path: string, method: string, body?: unknown) {
  return app.request(`/api/ec2/placement-groups${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function listGroups(): Promise<PlacementGroupSummary[]> {
  const response = await send('', 'GET');
  return ((await response.json()) as { placementGroups: PlacementGroupSummary[] }).placementGroups;
}

afterAll(async () => {
  for (const groupName of createdNames) {
    await getSeedClient()
      .send(new DeletePlacementGroupCommand({ GroupName: groupName }))
      .catch(() => undefined);
  }
});

describeLive('EC2 placement groups against the emulator', () => {
  it('should create a group per strategy with its spread level or partitions', async () => {
    // Arrange
    const names = {
      cluster: uniqueName(`${NAME_PREFIX}-cluster`),
      spread: uniqueName(`${NAME_PREFIX}-spread`),
      partition: uniqueName(`${NAME_PREFIX}-partition`),
    };
    Object.values(names).forEach((name) => createdNames.add(name));

    // Act
    const responses = await Promise.all([
      send('', 'POST', {
        groupName: names.cluster,
        strategy: 'cluster',
        tags: [{ key: 'a', value: 'b' }],
      }),
      send('', 'POST', { groupName: names.spread, strategy: 'spread', spreadLevel: 'rack' }),
      send('', 'POST', { groupName: names.partition, strategy: 'partition', partitionCount: 3 }),
    ]);

    // Assert
    expect(responses.map((response) => response.status)).toEqual([
      HTTP_CREATED,
      HTTP_CREATED,
      HTTP_CREATED,
    ]);
    const groups = new Map((await listGroups()).map((group) => [group.groupName, group]));
    expect(groups.get(names.cluster)).toMatchObject({
      strategy: 'cluster',
      state: 'available',
      tags: [{ key: 'a', value: 'b' }],
    });
    expect(groups.get(names.spread)).toMatchObject({ strategy: 'spread', spreadLevel: 'rack' });
    expect(groups.get(names.partition)).toMatchObject({ strategy: 'partition', partitionCount: 3 });
  });

  it('should keep a precision time group while a cluster group names it as its parent', async () => {
    // Arrange
    const parentName = uniqueName(`${NAME_PREFIX}-precision`);
    const childName = uniqueName(`${NAME_PREFIX}-child`);
    // The child comes first, so the clean-up can delete both
    [childName, parentName].forEach((name) => createdNames.add(name));

    // Act
    const parent = await send('', 'POST', { groupName: parentName, strategy: 'precision-time' });
    const { placementGroup } = (await parent.json()) as { placementGroup: { groupId: string } };
    const child = await send('', 'POST', {
      groupName: childName,
      strategy: 'cluster',
      parentGroupId: placementGroup.groupId,
    });
    const deletedWhileUsed = await send(`/${parentName}`, 'DELETE');

    // Assert
    expect([parent.status, child.status]).toEqual([HTTP_CREATED, HTTP_CREATED]);
    const groups = new Map((await listGroups()).map((group) => [group.groupName, group]));
    expect(groups.get(parentName)).toMatchObject({ strategy: 'precision-time' });
    expect(groups.get(childName)).toMatchObject({ parentGroupId: placementGroup.groupId });
    expect(await deletedWhileUsed.json()).toMatchObject({
      error: { code: 'InvalidPlacementGroup.InUse' },
    });
  });

  it('should refuse a duplicate name with 409, delete the group, then answer 404', async () => {
    // Arrange
    const groupName = uniqueName(NAME_PREFIX);
    createdNames.add(groupName);
    await send('', 'POST', { groupName, strategy: 'cluster' });

    // Act
    const duplicate = await send('', 'POST', { groupName, strategy: 'cluster' });
    const deleted = await send(`/${groupName}`, 'DELETE');
    const deletedAgain = await send(`/${groupName}`, 'DELETE');

    // Assert
    expect(duplicate.status).toBe(409);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(deletedAgain.status).toBe(404);
    createdNames.delete(groupName);
  });
});
