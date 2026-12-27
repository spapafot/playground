import {
  CopySnapshotCommand,
  DeleteAutoSnapshotCommand,
  DisableAddOnCommand,
  EnableAddOnCommand,
  GetAutoSnapshotsCommand,
  GetDiskCommand,
  GetInstanceCommand,
  LightsailClient,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { createAutoSnapshotsRoutes } from './routes.js';

const lightsailMock = mockClient(LightsailClient);
const DATE = '2026-12-27';

function routes() {
  return withApiErrors(createAutoSnapshotsRoutes(createTestLightsailContext()));
}

const sentRequests = () =>
  lightsailMock.commandCalls(EnableAddOnCommand).map((call) => call.args[0].input);

function mockAddOn(status: 'Enabled' | 'Disabled', snapshotTimeOfDay: string) {
  const addOns = [{ name: 'AutoSnapshot', status, snapshotTimeOfDay }];
  lightsailMock.on(GetInstanceCommand).resolves({ instance: { name: 'web', addOns } });
  lightsailMock.on(GetDiskCommand).resolves({ disk: { name: 'data', addOns } });
}

beforeEach(() => {
  lightsailMock.reset();
});

describe.each([
  ['an instance', '/instances/web', 'web'],
  ['a disk', '/disks/data', 'data'],
])('automatic snapshots of %s', (_label, path, resourceName) => {
  it('should turn them on at the given hour, and off without a time', async () => {
    // Arrange
    lightsailMock.on(EnableAddOnCommand).resolves({});
    lightsailMock.on(DisableAddOnCommand).resolves({});

    // Act
    const on = await callRoute(routes(), `${path}/auto-snapshot`, 'PUT', {
      enabled: true,
      snapshotTimeOfDay: '05:00',
    });
    const off = await callRoute(routes(), `${path}/auto-snapshot`, 'PUT', { enabled: false });

    // Assert
    expect([on.status, off.status]).toEqual([204, 204]);
    expect(sentRequests()).toEqual([
      {
        resourceName,
        addOnRequest: {
          addOnType: 'AutoSnapshot',
          autoSnapshotAddOnRequest: { snapshotTimeOfDay: '05:00' },
        },
      },
    ]);
    expect(lightsailMock.commandCalls(DisableAddOnCommand)[0]?.args[0].input).toEqual({
      resourceName,
      addOnType: 'AutoSnapshot',
    });
  });

  it('should refuse a new time when they were turned off elsewhere, and accept it from the new state', async () => {
    // Arrange
    mockAddOn('Disabled', '05:00');
    lightsailMock.on(EnableAddOnCommand).resolves({});
    const change = { enabled: true, snapshotTimeOfDay: '09:00' };

    // Act
    const outdated = await callRoute(routes(), `${path}/auto-snapshot`, 'PUT', {
      ...change,
      loaded: { enabled: true, snapshotTimeOfDay: '05:00' },
    });
    const sentAfterRefusal = sentRequests().length;
    const current = await callRoute(routes(), `${path}/auto-snapshot`, 'PUT', {
      ...change,
      loaded: { enabled: false, snapshotTimeOfDay: '05:00' },
    });

    // Assert
    expect(outdated.status).toBe(409);
    expect(outdated.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
    expect(sentAfterRefusal).toBe(0);
    expect(current.status).toBe(204);
    expect(sentRequests()).toHaveLength(1);
  });

  it('should list, delete and keep an automatic snapshot by its date', async () => {
    // Arrange
    lightsailMock.on(GetAutoSnapshotsCommand).resolves({
      autoSnapshots: [{ date: DATE, status: 'Success', createdAt: new Date(`${DATE}T06:00:00Z`) }],
    });
    lightsailMock.on(DeleteAutoSnapshotCommand).resolves({});
    lightsailMock.on(CopySnapshotCommand).resolves({});

    // Act
    const list = await callRoute(routes(), `${path}/auto-snapshots`);
    const kept = await callRoute(routes(), `${path}/auto-snapshots/${DATE}/keep`, 'POST', {
      snapshotName: 'before-upgrade',
    });
    const deleted = await callRoute(routes(), `${path}/auto-snapshots/${DATE}`, 'DELETE');

    // Assert
    expect(list.body).toEqual({
      autoSnapshots: [
        {
          date: DATE,
          status: 'Success',
          createdAt: '2026-12-27T06:00:00.000Z',
          fromAttachedDisks: [],
        },
      ],
    });
    expect([kept.status, deleted.status]).toEqual([204, 204]);
    expect(lightsailMock.commandCalls(CopySnapshotCommand)[0]?.args[0].input).toEqual({
      sourceResourceName: resourceName,
      restoreDate: DATE,
      targetSnapshotName: 'before-upgrade',
      sourceRegion: 'us-east-1',
    });
    expect(lightsailMock.commandCalls(DeleteAutoSnapshotCommand)[0]?.args[0].input).toEqual({
      resourceName,
      date: DATE,
    });
  });

  it.each([
    [
      'a time that is not a whole hour',
      'PUT',
      '/auto-snapshot',
      { enabled: true, snapshotTimeOfDay: '05:30' },
    ],
    ['a snapshot that is not named by a date', 'DELETE', '/auto-snapshots/latest', undefined],
    [
      'a manual snapshot name with spaces',
      'POST',
      `/auto-snapshots/${DATE}/keep`,
      { snapshotName: 'my copy' },
    ],
  ])('should refuse %s', async (_case, method, suffix, body) => {
    // Act
    const response = await callRoute(routes(), `${path}${suffix}`, method, body);

    // Assert
    expect(response.status).toBe(400);
    expect(lightsailMock.calls()).toHaveLength(0);
  });

  it('should say in plain words that an automatic snapshot is gone', async () => {
    // Arrange
    lightsailMock.on(GetAutoSnapshotsCommand).resolves({ autoSnapshots: [] });
    const snapshotPath = `${path}/auto-snapshots/${DATE}`;

    // Act
    const kept = await callRoute(routes(), `${snapshotPath}/keep`, 'POST', {
      snapshotName: 'copy',
    });
    const deleted = await callRoute(routes(), snapshotPath, 'DELETE');

    // Assert
    expect([kept.status, deleted.status]).toEqual([409, 409]);
    expect(JSON.stringify(kept.body)).toContain(
      `The automatic snapshot of ${DATE} no longer exists.`,
    );
    expect(lightsailMock.commandCalls(CopySnapshotCommand)).toHaveLength(0);
    expect(lightsailMock.commandCalls(DeleteAutoSnapshotCommand)).toHaveLength(0);
  });

  it('should answer with the reason when the resource is gone', async () => {
    // Arrange
    lightsailMock
      .on(GetAutoSnapshotsCommand)
      .rejects(lightsailError('NotFoundException', 'The resource does not exist'));

    // Act
    const response = await callRoute(routes(), `${path}/auto-snapshots`);

    // Assert
    expect(response.status).toBe(404);
  });
});
