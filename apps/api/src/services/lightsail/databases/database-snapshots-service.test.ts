import {
  CreateRelationalDatabaseSnapshotCommand,
  GetRelationalDatabaseSnapshotCommand,
  GetRelationalDatabaseSnapshotsCommand,
  LightsailClient,
  type RelationalDatabaseSnapshot,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createDatabaseSnapshot,
  listDatabaseSnapshots,
  toDatabaseSnapshotSummary,
} from './database-snapshots-service.js';
import { createTestLightsailContext } from '../lightsail-test-context.js';

const lightsailMock = mockClient(LightsailClient);
const context = createTestLightsailContext();

const SNAPSHOT: RelationalDatabaseSnapshot = {
  name: 'lc-ls-db-snap',
  arn: 'arn:aws:lightsail:us-east-1:000000000000:RelationalDatabaseSnapshot/713746b7',
  createdAt: new Date('2026-11-21T13:13:11.871Z'),
  location: { availabilityZone: 'us-east-1a', regionName: 'us-east-1' },
  tags: [{ key: 'k', value: 'v' }],
  engine: 'mysql',
  engineVersion: '8.4.11',
  sizeInGb: 40,
  state: 'available',
  fromRelationalDatabaseName: 'lc-ls-db-one',
  fromRelationalDatabaseArn: 'arn:aws:lightsail:us-east-1:000000000000:RelationalDatabase/f5d68375',
  fromRelationalDatabaseBundleId: 'micro_2_0',
  fromRelationalDatabaseBlueprintId: 'mysql_8_4',
};

describe('Lightsail database snapshots service', () => {
  beforeEach(() => {
    lightsailMock.reset();
  });

  it('should map a snapshot with the database it was taken of', () => {
    // Act
    const summary = toDatabaseSnapshotSummary(SNAPSHOT, 'us-east-1');

    // Assert
    expect(summary).toEqual({
      name: 'lc-ls-db-snap',
      arn: SNAPSHOT.arn,
      createdAt: '2026-11-21T13:13:11.871Z',
      location: { regionName: 'us-east-1', availabilityZone: 'us-east-1a' },
      engine: 'mysql',
      engineVersion: '8.4.11',
      sizeInGb: 40,
      state: 'available',
      fromDatabaseName: 'lc-ls-db-one',
      fromDatabaseArn: SNAPSHOT.fromRelationalDatabaseArn,
      fromBundleId: 'micro_2_0',
      fromBlueprintId: 'mysql_8_4',
      tags: [{ key: 'k', value: 'v' }],
    });
  });

  it('should read every page of snapshots', async () => {
    // Arrange
    lightsailMock
      .on(GetRelationalDatabaseSnapshotsCommand, { pageToken: undefined })
      .resolves({ relationalDatabaseSnapshots: [SNAPSHOT], nextPageToken: 'next' })
      .on(GetRelationalDatabaseSnapshotsCommand, { pageToken: 'next' })
      .resolves({ relationalDatabaseSnapshots: [{ ...SNAPSHOT, name: 'lc-ls-db-final' }] });

    // Act
    const snapshots = await listDatabaseSnapshots(context);

    // Assert
    expect(snapshots.map((snapshot) => snapshot.name)).toEqual(['lc-ls-db-snap', 'lc-ls-db-final']);
  });

  it('should take a snapshot with tags and answer it while it is created', async () => {
    // Arrange
    lightsailMock.on(CreateRelationalDatabaseSnapshotCommand).resolves({});
    lightsailMock
      .on(GetRelationalDatabaseSnapshotCommand)
      .resolves({ relationalDatabaseSnapshot: { ...SNAPSHOT, state: 'creating' } });

    // Act
    const snapshot = await createDatabaseSnapshot(context, {
      databaseName: 'lc-ls-db-one',
      snapshotName: 'lc-ls-db-snap',
      tags: [{ key: 'k', value: 'v' }],
    });

    // Assert
    expect(snapshot.state).toBe('creating');
    expect(
      lightsailMock.commandCalls(CreateRelationalDatabaseSnapshotCommand)[0]?.args[0].input,
    ).toEqual({
      relationalDatabaseName: 'lc-ls-db-one',
      relationalDatabaseSnapshotName: 'lc-ls-db-snap',
      tags: [{ key: 'k', value: 'v' }],
    });
  });
});
