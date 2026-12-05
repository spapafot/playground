import {
  CreateRelationalDatabaseCommand,
  CreateRelationalDatabaseFromSnapshotCommand,
  CreateRelationalDatabaseSnapshotCommand,
  DeleteRelationalDatabaseCommand,
  DeleteRelationalDatabaseSnapshotCommand,
  GetRelationalDatabaseCommand,
  GetRelationalDatabaseLogEventsCommand,
  GetRelationalDatabaseMasterUserPasswordCommand,
  GetRelationalDatabaseSnapshotCommand,
  LightsailClient,
  RebootRelationalDatabaseCommand,
  StartRelationalDatabaseCommand,
  StopRelationalDatabaseCommand,
  UpdateRelationalDatabaseCommand,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLightsailContext,
  lightsailError,
  withApiErrors,
} from '../lightsail-test-context.js';
import { createDatabasesRoutes } from './routes.js';

const lightsailMock = mockClient(LightsailClient);

const NEW_DATABASE = {
  name: 'lc-ls-db-one',
  blueprintId: 'mysql_8_4',
  bundleId: 'micro_2_0',
  masterUsername: 'dbmasteruser',
  masterDatabaseName: 'dbmaster',
};

function routes() {
  return withApiErrors(createDatabasesRoutes(createTestLightsailContext()));
}

describe('Lightsail databases routes', () => {
  beforeEach(() => {
    lightsailMock.reset();
    lightsailMock
      .on(GetRelationalDatabaseCommand)
      .resolves({ relationalDatabase: { name: 'lc-ls-db-one', state: 'creating' } });
  });

  describe('POST /databases', () => {
    it('should create a database with a generated password and answer 201', async () => {
      // Arrange
      lightsailMock.on(CreateRelationalDatabaseCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/databases', 'POST', {
        ...NEW_DATABASE,
        availabilityZone: 'us-east-1b',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        database: { name: 'lc-ls-db-one', state: 'creating' },
      });
      const input = lightsailMock.commandCalls(CreateRelationalDatabaseCommand)[0]?.args[0].input;
      expect(input).toMatchObject({ availabilityZone: 'us-east-1b' });
      expect(input?.masterUserPassword).toBeUndefined();
    });

    it('should create from a snapshot when snapshotName is given', async () => {
      // Arrange
      lightsailMock.on(CreateRelationalDatabaseFromSnapshotCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/databases', 'POST', {
        name: 'lc-ls-db-one',
        snapshotName: 'lc-ls-db-snap',
        bundleId: 'small_2_0',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(
        lightsailMock.commandCalls(CreateRelationalDatabaseFromSnapshotCommand)[0]?.args[0].input,
      ).toMatchObject({
        relationalDatabaseName: 'lc-ls-db-one',
        relationalDatabaseSnapshotName: 'lc-ls-db-snap',
        relationalDatabaseBundleId: 'small_2_0',
      });
      expect(lightsailMock.commandCalls(CreateRelationalDatabaseCommand)).toHaveLength(0);
    });

    it('should refuse credentials on a database created from a snapshot', async () => {
      // Act
      const response = await callRoute(routes(), '/databases', 'POST', {
        name: 'lc-ls-db-one',
        snapshotName: 'lc-ls-db-snap',
        masterUsername: 'other',
      });

      // Assert
      expect(response.status).toBe(400);
      expect(JSON.stringify(response.body)).toContain('masterUsername');
      expect(lightsailMock.commandCalls(CreateRelationalDatabaseFromSnapshotCommand)).toHaveLength(
        0,
      );
    });

    it('should name every missing field of a new database', async () => {
      // Act
      const response = await callRoute(routes(), '/databases', 'POST', { name: 'lc-ls-db-one' });

      // Assert
      expect(response.status).toBe(400);
      const message = JSON.stringify(response.body);
      for (const field of ['blueprintId', 'bundleId', 'masterUsername', 'masterDatabaseName']) {
        expect(message).toContain(field);
      }
    });

    it.each([
      ['a password with a slash', { masterUserPassword: 'abc/defgh' }],
      ['a password of 7 characters', { masterUserPassword: 'Abcdef1' }],
      ['a user name that starts with a digit', { masterUsername: '1user' }],
      ['a zone of another Region', { availabilityZone: 'eu-west-1a' }],
      ['a name with a dot', { name: 'lc.ls.db' }],
    ])('should refuse %s', async (_case, override) => {
      // Act
      const response = await callRoute(routes(), '/databases', 'POST', {
        ...NEW_DATABASE,
        ...override,
      });

      // Assert
      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(CreateRelationalDatabaseCommand)).toHaveLength(0);
    });

    it('should answer 409 when the name is taken', async () => {
      // Arrange
      lightsailMock
        .on(CreateRelationalDatabaseCommand)
        .rejects(
          lightsailError(
            'InvalidInputException',
            "a relational database named 'lc-ls-db-one' already exists",
          ),
        );

      // Act
      const response = await callRoute(routes(), '/databases', 'POST', NEW_DATABASE);

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe('GET /databases/:name', () => {
    it('should answer 404 for a missing database', async () => {
      // Arrange
      lightsailMock
        .on(GetRelationalDatabaseCommand)
        .rejects(lightsailError('NotFoundException', 'The specified resource does not exist'));

      // Act
      const response = await callRoute(routes(), '/databases/lc-ls-db-missing');

      // Assert
      expect(response.status).toBe(404);
    });
  });

  describe('DELETE /databases/:name', () => {
    it('should delete without a final snapshot when asked to skip it', async () => {
      // Arrange
      lightsailMock.on(DeleteRelationalDatabaseCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/databases/lc-ls-db-one', 'DELETE', {
        skipFinalSnapshot: true,
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        lightsailMock.commandCalls(DeleteRelationalDatabaseCommand)[0]?.args[0].input,
      ).toMatchObject({ skipFinalSnapshot: true });
    });

    it('should take the named final snapshot', async () => {
      // Arrange
      lightsailMock.on(DeleteRelationalDatabaseCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/databases/lc-ls-db-one', 'DELETE', {
        finalSnapshotName: 'lc-ls-db-final',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        lightsailMock.commandCalls(DeleteRelationalDatabaseCommand)[0]?.args[0].input,
      ).toMatchObject({
        skipFinalSnapshot: false,
        finalRelationalDatabaseSnapshotName: 'lc-ls-db-final',
      });
    });

    it.each([
      ['neither choice', {}],
      ['both choices', { skipFinalSnapshot: true, finalSnapshotName: 'lc-ls-db-final' }],
    ])('should refuse %s', async (_case, body) => {
      // Act
      const response = await callRoute(routes(), '/databases/lc-ls-db-one', 'DELETE', body);

      // Assert
      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(DeleteRelationalDatabaseCommand)).toHaveLength(0);
    });
  });

  describe('state actions', () => {
    it('should start, stop and reboot the database', async () => {
      // Arrange
      lightsailMock.on(StartRelationalDatabaseCommand).resolves({});
      lightsailMock.on(StopRelationalDatabaseCommand).resolves({});
      lightsailMock.on(RebootRelationalDatabaseCommand).resolves({});

      // Act
      const statuses = [];
      for (const action of ['start', 'stop', 'reboot']) {
        statuses.push(
          (await callRoute(routes(), `/databases/lc-ls-db-one/${action}`, 'POST')).status,
        );
      }

      // Assert
      expect(statuses).toEqual([204, 204, 204]);
      expect(lightsailMock.commandCalls(StopRelationalDatabaseCommand)[0]?.args[0].input).toEqual({
        relationalDatabaseName: 'lc-ls-db-one',
      });
    });

    it('should answer 409 with the message when the state does not allow the action', async () => {
      // Arrange
      const message =
        'The relational database lc-ls-db-one is stopped: a database can be rebooted only while it is available.';
      lightsailMock
        .on(RebootRelationalDatabaseCommand)
        .rejects(lightsailError('OperationFailureException', message));

      // Act
      const response = await callRoute(routes(), '/databases/lc-ls-db-one/reboot', 'POST');

      // Assert
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { message } });
    });
  });

  describe('PATCH /databases/:name', () => {
    it('should apply public mode and backup retention together', async () => {
      // Arrange
      lightsailMock.on(UpdateRelationalDatabaseCommand).resolves({});

      // Act
      const response = await callRoute(routes(), '/databases/lc-ls-db-one', 'PATCH', {
        publiclyAccessible: true,
        backupRetentionEnabled: false,
        preferredBackupWindow: '03:00-03:30',
        preferredMaintenanceWindow: 'Wed:04:00-Wed:04:30',
      });

      // Assert
      expect(response.status).toBe(204);
      expect(
        lightsailMock.commandCalls(UpdateRelationalDatabaseCommand)[0]?.args[0].input,
      ).toMatchObject({
        publiclyAccessible: true,
        disableBackupRetention: true,
        preferredBackupWindow: '03:00-03:30',
        preferredMaintenanceWindow: 'Wed:04:00-Wed:04:30',
        applyImmediately: true,
      });
    });

    it.each([
      ['no change', {}],
      [
        'a rotation and a new password',
        { rotateMasterUserPassword: true, masterUserPassword: 'NewPassword1' },
      ],
      ['a backup window without minutes', { preferredBackupWindow: '3-4' }],
      ['a maintenance window without days', { preferredMaintenanceWindow: '04:00-04:30' }],
    ])('should refuse %s', async (_case, body) => {
      // Act
      const response = await callRoute(routes(), '/databases/lc-ls-db-one', 'PATCH', body);

      // Assert
      expect(response.status).toBe(400);
      expect(lightsailMock.commandCalls(UpdateRelationalDatabaseCommand)).toHaveLength(0);
    });
  });

  describe('GET /databases/:name/password', () => {
    it('should answer the current password and forbid caching it', async () => {
      // Arrange
      lightsailMock
        .on(GetRelationalDatabaseMasterUserPasswordCommand)
        .resolves({ masterUserPassword: 'Secret-pass1' });

      // Act
      const response = await callRoute(routes(), '/databases/lc-ls-db-one/password');

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ password: { value: 'Secret-pass1', createdAt: null } });
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(
        lightsailMock.commandCalls(GetRelationalDatabaseMasterUserPasswordCommand)[0]?.args[0]
          .input,
      ).toMatchObject({ passwordVersion: 'CURRENT' });
    });

    it('should refuse the PENDING version', async () => {
      // Act
      const response = await callRoute(
        routes(),
        '/databases/lc-ls-db-one/password?version=PENDING',
      );

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('GET /databases/:name/log-events', () => {
    it('should pass the stream and the forward token', async () => {
      // Arrange
      lightsailMock
        .on(GetRelationalDatabaseLogEventsCommand)
        .resolves({ resourceLogEvents: [], nextForwardToken: 'f/2' });

      // Act
      const response = await callRoute(
        routes(),
        `/databases/lc-ls-db-one/log-events?stream=${encodeURIComponent('error/mysql-error.log')}&token=f%2F1`,
      );

      // Assert
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ events: [], nextForwardToken: 'f/2' });
      expect(
        lightsailMock.commandCalls(GetRelationalDatabaseLogEventsCommand)[0]?.args[0].input,
      ).toMatchObject({ logStreamName: 'error/mysql-error.log', pageToken: 'f/1' });
    });

    it('should refuse a request without a stream', async () => {
      // Act
      const response = await callRoute(routes(), '/databases/lc-ls-db-one/log-events');

      // Assert
      expect(response.status).toBe(400);
    });
  });

  describe('database snapshots', () => {
    it('should take a snapshot of the database and answer 201', async () => {
      // Arrange
      lightsailMock.on(CreateRelationalDatabaseSnapshotCommand).resolves({});
      lightsailMock.on(GetRelationalDatabaseSnapshotCommand).resolves({
        relationalDatabaseSnapshot: { name: 'lc-ls-db-snap', state: 'creating' },
      });

      // Act
      const response = await callRoute(routes(), '/databases/lc-ls-db-one/snapshots', 'POST', {
        snapshotName: 'lc-ls-db-snap',
      });

      // Assert
      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        snapshot: { name: 'lc-ls-db-snap', state: 'creating' },
      });
      expect(
        lightsailMock.commandCalls(CreateRelationalDatabaseSnapshotCommand)[0]?.args[0].input,
      ).toMatchObject({ relationalDatabaseName: 'lc-ls-db-one' });
    });

    it('should delete a snapshot and answer 404 for a missing one', async () => {
      // Arrange
      lightsailMock
        .on(DeleteRelationalDatabaseSnapshotCommand, {
          relationalDatabaseSnapshotName: 'lc-ls-db-snap',
        })
        .resolves({})
        .on(DeleteRelationalDatabaseSnapshotCommand, {
          relationalDatabaseSnapshotName: 'lc-ls-db-gone',
        })
        .rejects(lightsailError('NotFoundException'));

      // Act
      const deleted = await callRoute(routes(), '/database-snapshots/lc-ls-db-snap', 'DELETE');
      const missing = await callRoute(routes(), '/database-snapshots/lc-ls-db-gone', 'DELETE');

      // Assert
      expect(deleted.status).toBe(204);
      expect(missing.status).toBe(404);
    });
  });
});
