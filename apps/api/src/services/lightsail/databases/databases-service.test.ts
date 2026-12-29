import {
  CreateRelationalDatabaseCommand,
  CreateRelationalDatabaseFromSnapshotCommand,
  DeleteRelationalDatabaseCommand,
  GetRelationalDatabaseCommand,
  GetRelationalDatabaseEventsCommand,
  GetRelationalDatabaseLogEventsCommand,
  GetRelationalDatabaseMasterUserPasswordCommand,
  GetRelationalDatabasesCommand,
  LightsailClient,
  UpdateRelationalDatabaseCommand,
  type RelationalDatabase,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestLightsailContext } from '../lightsail-test-context.js';
import {
  createDatabase,
  createDatabaseFromSnapshot,
  deleteDatabase,
  getLogEvents,
  getMasterPassword,
  listDatabaseEvents,
  listDatabases,
  toDatabaseEndpoint,
  toDatabaseSummary,
  toUpdateParameters,
  updateDatabase,
} from './databases-service.js';

const lightsailMock = mockClient(LightsailClient);
const context = createTestLightsailContext();

// GetRelationalDatabase as the emulator answers it once the database is available
const AVAILABLE_DATABASE: RelationalDatabase = {
  name: 'lc-ls-db-one',
  arn: 'arn:aws:lightsail:us-east-1:000000000000:RelationalDatabase/f5d68375',
  createdAt: new Date('2026-11-21T13:12:31.244Z'),
  location: { availabilityZone: 'us-east-1a', regionName: 'us-east-1' },
  tags: [{ key: 'env', value: 'dev' }, { key: 'solo' }],
  relationalDatabaseBlueprintId: 'mysql_8_4',
  relationalDatabaseBundleId: 'micro_2_0',
  masterDatabaseName: 'dbmaster',
  hardware: { cpuCount: 2, diskSizeInGb: 40, ramSizeInGb: 1 },
  state: 'available',
  backupRetentionEnabled: true,
  engine: 'mysql',
  engineVersion: '8.4.11',
  masterUsername: 'dbmasteruser',
  preferredBackupWindow: '01:00-01:30',
  preferredMaintenanceWindow: 'Tue:11:30-Tue:12:00',
  publiclyAccessible: false,
  masterEndpoint: { port: 9300, address: '0.0.0.0' },
  caCertificateIdentifier: 'rds-ca-rsa2048-g1',
};

describe('Lightsail databases service', () => {
  beforeEach(() => {
    lightsailMock.reset();
  });

  describe('toDatabaseSummary', () => {
    it('should map an available database with its loopback endpoint and tags', () => {
      // Act
      const summary = toDatabaseSummary(AVAILABLE_DATABASE, 'us-east-1', '127.0.0.1');

      // Assert
      expect(summary).toEqual({
        name: 'lc-ls-db-one',
        arn: AVAILABLE_DATABASE.arn,
        createdAt: '2026-11-21T13:12:31.244Z',
        location: { regionName: 'us-east-1', availabilityZone: 'us-east-1a' },
        engine: 'mysql',
        engineVersion: '8.4.11',
        blueprintId: 'mysql_8_4',
        bundleId: 'micro_2_0',
        cpuCount: 2,
        ramSizeInGb: 1,
        diskSizeInGb: 40,
        state: 'available',
        secondaryAvailabilityZone: null,
        masterUsername: 'dbmasteruser',
        masterDatabaseName: 'dbmaster',
        endpoint: {
          address: '127.0.0.1',
          port: 9300,
          emulatorAddress: '0.0.0.0',
          hasUnknownPort: false,
        },
        publiclyAccessible: false,
        backupRetentionEnabled: true,
        preferredBackupWindow: '01:00-01:30',
        preferredMaintenanceWindow: 'Tue:11:30-Tue:12:00',
        latestRestorableTime: null,
        caCertificateIdentifier: 'rds-ca-rsa2048-g1',
        tags: [
          { key: 'env', value: 'dev' },
          { key: 'solo', value: null },
        ],
      });
    });

    it('should answer nulls for a database that is still being created', () => {
      // Act
      const summary = toDatabaseSummary(
        { name: 'lc-ls-db-new', state: 'creating' },
        'us-east-1',
        '127.0.0.1',
      );

      // Assert
      expect(summary.endpoint).toBeNull();
      expect(summary.cpuCount).toBeNull();
      expect(summary.location).toEqual({ regionName: 'us-east-1', availabilityZone: 'all' });
      expect(summary.tags).toEqual([]);
    });
  });

  describe('toDatabaseEndpoint', () => {
    it('should keep an address that is not a wildcard', () => {
      expect(toDatabaseEndpoint({ address: '10.0.0.5', port: 3306 }, '127.0.0.1')).toEqual({
        address: '10.0.0.5',
        port: 3306,
        emulatorAddress: '10.0.0.5',
        hasUnknownPort: false,
      });
    });

    it('should keep a name under .localhost and say that its port is not the real one', () => {
      const address = 'ls-0123.4567.us-east-1.rds.localhost';

      expect(toDatabaseEndpoint({ address, port: 3306 }, '127.0.0.1')).toEqual({
        address,
        port: 3306,
        emulatorAddress: address,
        hasUnknownPort: true,
      });
    });

    it('should answer null without a port', () => {
      expect(toDatabaseEndpoint({ address: '0.0.0.0' }, '127.0.0.1')).toBeNull();
    });
  });

  describe('toUpdateParameters', () => {
    it('should turn backup retention into the enable or disable flag and apply at once', () => {
      // Act
      const enable = toUpdateParameters('lc-ls-db-one', { backupRetentionEnabled: true });
      const disable = toUpdateParameters('lc-ls-db-one', { backupRetentionEnabled: false });

      // Assert
      expect(enable).toMatchObject({ enableBackupRetention: true, applyImmediately: true });
      expect(enable.disableBackupRetention).toBeUndefined();
      expect(disable).toMatchObject({ disableBackupRetention: true });
      expect(disable.enableBackupRetention).toBeUndefined();
    });
  });

  describe('listDatabases', () => {
    it('should read every page', async () => {
      // Arrange
      lightsailMock
        .on(GetRelationalDatabasesCommand, { pageToken: undefined })
        .resolves({ relationalDatabases: [AVAILABLE_DATABASE], nextPageToken: 'next' })
        .on(GetRelationalDatabasesCommand, { pageToken: 'next' })
        .resolves({ relationalDatabases: [{ ...AVAILABLE_DATABASE, name: 'lc-ls-db-two' }] });

      // Act
      const databases = await listDatabases(context);

      // Assert
      expect(databases.map((database) => database.name)).toEqual(['lc-ls-db-one', 'lc-ls-db-two']);
    });
  });

  describe('createDatabase', () => {
    it('should create the database and answer it as GetRelationalDatabase shows it', async () => {
      // Arrange
      lightsailMock.on(CreateRelationalDatabaseCommand).resolves({});
      lightsailMock
        .on(GetRelationalDatabaseCommand)
        .resolves({ relationalDatabase: { ...AVAILABLE_DATABASE, state: 'creating' } });

      // Act
      const database = await createDatabase(context, {
        name: 'lc-ls-db-one',
        blueprintId: 'mysql_8_4',
        bundleId: 'micro_2_0',
        masterUsername: 'dbmasteruser',
        masterDatabaseName: 'dbmaster',
        tags: [{ key: 'env', value: 'dev' }, { key: 'solo' }],
      });

      // Assert
      expect(database.state).toBe('creating');
      expect(lightsailMock.commandCalls(CreateRelationalDatabaseCommand)[0]?.args[0].input).toEqual(
        {
          relationalDatabaseName: 'lc-ls-db-one',
          relationalDatabaseBlueprintId: 'mysql_8_4',
          relationalDatabaseBundleId: 'micro_2_0',
          masterUsername: 'dbmasteruser',
          masterDatabaseName: 'dbmaster',
          tags: [{ key: 'env', value: 'dev' }, { key: 'solo' }],
        },
      );
    });

    it('should create from a snapshot with its own bundle and zone', async () => {
      // Arrange
      lightsailMock.on(CreateRelationalDatabaseFromSnapshotCommand).resolves({});
      lightsailMock.on(GetRelationalDatabaseCommand).resolves({
        relationalDatabase: { ...AVAILABLE_DATABASE, name: 'lc-ls-db-copy' },
      });

      // Act
      await createDatabaseFromSnapshot(context, {
        name: 'lc-ls-db-copy',
        snapshotName: 'lc-ls-db-snap',
        bundleId: 'small_2_0',
        availabilityZone: 'us-east-1c',
      });

      // Assert
      expect(
        lightsailMock.commandCalls(CreateRelationalDatabaseFromSnapshotCommand)[0]?.args[0].input,
      ).toEqual({
        relationalDatabaseName: 'lc-ls-db-copy',
        relationalDatabaseSnapshotName: 'lc-ls-db-snap',
        relationalDatabaseBundleId: 'small_2_0',
        availabilityZone: 'us-east-1c',
      });
    });
  });

  describe('deleteDatabase', () => {
    it('should skip the final snapshot when none is named', async () => {
      // Arrange
      lightsailMock.on(DeleteRelationalDatabaseCommand).resolves({});

      // Act
      await deleteDatabase(context, 'lc-ls-db-one', {});

      // Assert
      expect(lightsailMock.commandCalls(DeleteRelationalDatabaseCommand)[0]?.args[0].input).toEqual(
        { relationalDatabaseName: 'lc-ls-db-one', skipFinalSnapshot: true },
      );
    });

    it('should take the named final snapshot', async () => {
      // Arrange
      lightsailMock.on(DeleteRelationalDatabaseCommand).resolves({});

      // Act
      await deleteDatabase(context, 'lc-ls-db-one', { finalSnapshotName: 'lc-ls-db-final' });

      // Assert
      expect(lightsailMock.commandCalls(DeleteRelationalDatabaseCommand)[0]?.args[0].input).toEqual(
        {
          relationalDatabaseName: 'lc-ls-db-one',
          skipFinalSnapshot: false,
          finalRelationalDatabaseSnapshotName: 'lc-ls-db-final',
        },
      );
    });
  });

  describe('updateDatabase', () => {
    it('should send only the changes asked for', async () => {
      // Arrange
      lightsailMock.on(UpdateRelationalDatabaseCommand).resolves({});

      // Act
      await updateDatabase(context, 'lc-ls-db-one', { rotateMasterUserPassword: true });

      // Assert
      const input = lightsailMock.commandCalls(UpdateRelationalDatabaseCommand)[0]?.args[0].input;
      expect(JSON.parse(JSON.stringify(input))).toEqual({
        relationalDatabaseName: 'lc-ls-db-one',
        rotateMasterUserPassword: true,
        applyImmediately: true,
      });
    });
  });

  describe('getMasterPassword', () => {
    it('should ask for the version and answer the value with its date', async () => {
      // Arrange
      lightsailMock.on(GetRelationalDatabaseMasterUserPasswordCommand).resolves({
        masterUserPassword: 'HA%ae~XhD]1;wDg23A~P',
        createdAt: new Date('2026-11-21T13:12:31.244Z'),
      });

      // Act
      const password = await getMasterPassword(context, 'lc-ls-db-one', 'PREVIOUS');

      // Assert
      expect(password).toEqual({
        value: 'HA%ae~XhD]1;wDg23A~P',
        createdAt: '2026-11-21T13:12:31.244Z',
      });
      expect(
        lightsailMock.commandCalls(GetRelationalDatabaseMasterUserPasswordCommand)[0]?.args[0]
          .input,
      ).toEqual({ relationalDatabaseName: 'lc-ls-db-one', passwordVersion: 'PREVIOUS' });
    });
  });

  describe('listDatabaseEvents', () => {
    it('should read the 14-day window page by page', async () => {
      // Arrange
      lightsailMock
        .on(GetRelationalDatabaseEventsCommand, { pageToken: undefined })
        .resolves({
          relationalDatabaseEvents: [
            {
              resource: 'lc-ls-db-one',
              createdAt: new Date('2026-11-21T13:12:31.744Z'),
              message: 'Database created',
              eventCategories: ['creation'],
            },
          ],
          nextPageToken: '9',
        })
        .on(GetRelationalDatabaseEventsCommand, { pageToken: '9' })
        .resolves({ relationalDatabaseEvents: [{ message: 'Database stopped' }] });

      // Act
      const events = await listDatabaseEvents(context, 'lc-ls-db-one');

      // Assert
      expect(events).toEqual([
        {
          createdAt: '2026-11-21T13:12:31.744Z',
          message: 'Database created',
          categories: ['creation'],
        },
        { createdAt: null, message: 'Database stopped', categories: [] },
      ]);
      expect(
        lightsailMock.commandCalls(GetRelationalDatabaseEventsCommand)[0]?.args[0].input,
      ).toMatchObject({ durationInMinutes: 20160 });
    });
  });

  describe('getLogEvents', () => {
    it('should read from the oldest event without a token', async () => {
      // Arrange
      lightsailMock.on(GetRelationalDatabaseLogEventsCommand).resolves({
        resourceLogEvents: [
          { createdAt: new Date('2026-11-21T13:12:31.744Z'), message: 'Database created' },
        ],
        nextForwardToken: 'f/1',
        nextBackwardToken: 'b/0',
      });

      // Act
      const page = await getLogEvents(context, 'lc-ls-db-one', {
        streamName: 'error/mysql-error-running.log',
      });

      // Assert
      expect(page).toEqual({
        events: [{ createdAt: '2026-11-21T13:12:31.744Z', message: 'Database created' }],
        nextForwardToken: 'f/1',
        nextBackwardToken: 'b/0',
      });
      expect(
        lightsailMock.commandCalls(GetRelationalDatabaseLogEventsCommand)[0]?.args[0].input,
      ).toMatchObject({ logStreamName: 'error/mysql-error-running.log', startFromHead: true });
    });

    it('should continue from a forward token', async () => {
      // Arrange
      lightsailMock.on(GetRelationalDatabaseLogEventsCommand).resolves({ resourceLogEvents: [] });

      // Act
      const page = await getLogEvents(context, 'lc-ls-db-one', {
        streamName: 'error/postgresql.log',
        token: 'f/1',
      });

      // Assert
      expect(page).toEqual({ events: [], nextForwardToken: null, nextBackwardToken: null });
      const input = lightsailMock.commandCalls(GetRelationalDatabaseLogEventsCommand)[0]?.args[0]
        .input;
      expect(input?.pageToken).toBe('f/1');
      expect(input?.startFromHead).toBeUndefined();
    });
  });
});
