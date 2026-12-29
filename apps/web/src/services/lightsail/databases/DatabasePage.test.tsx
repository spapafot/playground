import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { testRegion } from '../lightsail-test-data';
import {
  DATABASE_SNAPSHOTS_API,
  DATABASES_API,
  databaseApi,
  databaseSnapshotApi,
  testDatabase,
  testDatabaseSnapshot,
} from './databases-test-data';

const NAME = 'lc-ls-db-1';
const PAGE = `/lightsail/databases/${NAME}`;
const ERROR_LOG = 'error/mysql-error-running.log';

function logEventsApi(stream: string, token?: string): string {
  const query = new URLSearchParams({ stream });
  if (token) query.set('token', token);
  return `${databaseApi(NAME, '/log-events')}?${query.toString()}`;
}

function mockDatabasePage(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    '/api/lightsail/catalog/region': { body: { region: testRegion } },
    [databaseApi(NAME)]: { body: { database: testDatabase() } },
    [DATABASES_API]: { body: { databases: [testDatabase()] } },
    ...extra,
  });
}

describe('DatabasePage', () => {
  describe('Connect tab', () => {
    it('should show the loopback endpoint and the credentials with the password hidden', async () => {
      // Arrange
      mockDatabasePage();

      // Act
      renderApp(PAGE);

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: NAME })).toBeInTheDocument();
      expect(
        await screen.findByText(
          'MySQL 8.4.11 · 1 GB RAM, 2 vCPUs, 40 GB SSD · Virginia, Zone A (us-east-1a)',
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('Available')).toBeInTheDocument();
      expect(screen.getByText('127.0.0.1:9300')).toBeInTheDocument();
      expect(screen.getByText('dbmasteruser')).toBeInTheDocument();
      expect(screen.getByText('dbmaster')).toBeInTheDocument();
      expect(screen.getByText('********')).toBeInTheDocument();
      expect(screen.getByText(/reports the endpoint as 0\.0\.0\.0:9300/)).toBeInTheDocument();
    });

    it('should warn when the emulator does not report the port it listens on', async () => {
      // Arrange
      const address = 'ls-0123.4567.us-east-1.rds.localhost';
      const endpoint = { address, port: 3306, emulatorAddress: address, hasUnknownPort: true };
      mockDatabasePage({
        [databaseApi(NAME)]: { body: { database: { ...testDatabase(), endpoint } } },
      });

      // Act
      renderApp(PAGE);

      // Assert
      expect(await screen.findByText(`${address}:3306`)).toBeInTheDocument();
      expect(screen.getByText('The port of this database is not known')).toBeInTheDocument();
      expect(screen.queryByText('Connecting from this machine')).not.toBeInTheDocument();
    });

    it('should fetch the password only when asked and hide it again', async () => {
      // Arrange
      const user = userEvent.setup();
      const passwordApi = `${databaseApi(NAME, '/password')}?version=CURRENT`;
      const fetchMock = mockDatabasePage({
        [passwordApi]: { body: { password: { value: 'HA%ae~XhD]1', createdAt: null } } },
      });
      renderApp(PAGE);
      await screen.findByText('********');
      expect(getRequestBodies(fetchMock, 'GET', passwordApi)).toHaveLength(0);

      // Act
      await user.click(screen.getByRole('button', { name: 'Show password' }));

      // Assert
      expect(await screen.findByText('HA%ae~XhD]1')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Hide password' }));

      // Assert
      expect(screen.queryByText('HA%ae~XhD]1')).toBeNull();
      expect(screen.getByText('********')).toBeInTheDocument();
    });

    it('should rotate the password from "Change password"', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockDatabasePage({ [`PATCH ${databaseApi(NAME)}`]: { status: 204 } });
      renderApp(PAGE);
      await user.click(await screen.findByRole('button', { name: 'Change password' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Change password' }));

      // Act
      await user.click(dialog.getByRole('button', { name: 'Change password' }));

      // Assert
      expect(await screen.findByText(`Changed the password of ${NAME}.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', databaseApi(NAME))).toEqual([
        { rotateMasterUserPassword: true },
      ]);
    });
  });

  describe('header actions', () => {
    it('should stop an available database', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockDatabasePage({
        [`POST ${databaseApi(NAME, '/stop')}`]: { status: 204 },
      });
      renderApp(PAGE);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Stop' }));

      // Assert
      expect(await screen.findByText(`Database ${NAME} is stopping.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', databaseApi(NAME, '/stop'))).toHaveLength(1);
    });

    it('should offer Start and no Reboot for a stopped database', async () => {
      // Arrange
      mockDatabasePage({
        [databaseApi(NAME)]: { body: { database: testDatabase({ state: 'stopped' }) } },
      });

      // Act
      renderApp(PAGE);

      // Assert
      expect(await screen.findByRole('button', { name: 'Start' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Reboot' })).toBeDisabled();
    });
  });

  it('should turn public mode on from the Networking tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDatabasePage({ [`PATCH ${databaseApi(NAME)}`]: { status: 204 } });
    renderApp(`${PAGE}?tab=networking`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: 'Public mode' }));

    // Assert
    expect(await screen.findByText(`Public mode of ${NAME} is on.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', databaseApi(NAME))).toEqual([
      { publiclyAccessible: true },
    ]);
  });

  describe('Snapshots & backups tab', () => {
    const ownSnapshot = testDatabaseSnapshot();
    const otherSnapshot = testDatabaseSnapshot({
      name: 'lc-ls-db-other-snap',
      fromDatabaseName: 'lc-ls-db-other',
    });

    function mockSnapshotsTab() {
      return mockDatabasePage({
        [DATABASE_SNAPSHOTS_API]: { body: { snapshots: [ownSnapshot, otherSnapshot] } },
        [`PATCH ${databaseApi(NAME)}`]: { status: 204 },
        [`POST ${databaseApi(NAME, '/snapshots')}`]: {
          status: 201,
          body: { snapshot: testDatabaseSnapshot({ name: 'lc-ls-db-1-new', state: 'creating' }) },
        },
      });
    }

    it("should list only this database's snapshots and turn automatic backups off", async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSnapshotsTab();
      renderApp(`${PAGE}?tab=snapshots`);
      expect(await screen.findByText(ownSnapshot.name)).toBeInTheDocument();
      expect(screen.queryByText(otherSnapshot.name)).toBeNull();
      expect(screen.getByText('01:00-01:30 UTC')).toBeInTheDocument();
      expect(screen.getByText('Tue:11:30-Tue:12:00 UTC')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Automatic backups' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PATCH', databaseApi(NAME))).toEqual([
          { backupRetentionEnabled: false },
        ]),
      );
    });

    it('should check the backup window before saving it', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSnapshotsTab();
      renderApp(`${PAGE}?tab=snapshots`);
      await user.click(await screen.findByRole('button', { name: 'Edit backup window' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Edit backup window' }));
      const input = dialog.getByRole('textbox', { name: 'Preferred backup window' });

      // Act
      await user.clear(input);
      await user.type(input, '03:00-03:10');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(dialog.getByText('The window must be at least 30 minutes.')).toBeInTheDocument();

      // Act
      await user.clear(input);
      await user.type(input, '03:00-03:30');
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PATCH', databaseApi(NAME))).toEqual([
          { preferredBackupWindow: '03:00-03:30' },
        ]),
      );
    });

    it('should create a snapshot with the name typed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSnapshotsTab();
      renderApp(`${PAGE}?tab=snapshots`);
      await screen.findByText(ownSnapshot.name);
      await user.click(screen.getByRole('button', { name: 'Create snapshot' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Create snapshot' }));
      const input = dialog.getByRole('textbox', { name: 'Snapshot name' });

      // Act
      await user.clear(input);
      await user.type(input, 'lc-ls-db-1-new');
      await user.click(dialog.getByRole('button', { name: 'Create snapshot' }));

      // Assert
      expect(
        await screen.findByText('Started creating snapshot lc-ls-db-1-new.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', databaseApi(NAME, '/snapshots'))).toEqual([
        { snapshotName: 'lc-ls-db-1-new' },
      ]);
    });

    it('should confirm the delete of a snapshot that polling already dropped', async () => {
      // Arrange
      const user = userEvent.setup();
      const creating = testDatabaseSnapshot({ name: 'lc-ls-db-1-new', state: 'creating' });
      let snapshots = [ownSnapshot, creating];
      const fetchMock = mockDatabasePage({
        [DATABASE_SNAPSHOTS_API]: () => ({ body: { snapshots } }),
        [`DELETE ${databaseSnapshotApi(ownSnapshot.name)}`]: async () => {
          snapshots = [creating];
          // The tab polls while a snapshot is being created, so the row can go before the answer
          await waitFor(() =>
            expect(screen.queryByRole('radio', { name: `Select ${ownSnapshot.name}` })).toBeNull(),
          );
          return { status: 204 };
        },
      });
      renderApp(`${PAGE}?tab=snapshots`);
      await user.click(await screen.findByRole('radio', { name: `Select ${ownSnapshot.name}` }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(
        await screen.findByRole('dialog', { name: `Delete snapshot ${ownSnapshot.name}?` }),
      );
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText(`Successfully deleted snapshot ${ownSnapshot.name}.`),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'DELETE', databaseSnapshotApi(ownSnapshot.name)),
      ).toHaveLength(1);
    });

    it('should open the create form from a snapshot', async () => {
      // Arrange
      const user = userEvent.setup();
      mockSnapshotsTab();
      renderApp(`${PAGE}?tab=snapshots`);
      await user.click(await screen.findByRole('radio', { name: `Select ${ownSnapshot.name}` }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Create new database' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Create a database' }),
      ).toBeInTheDocument();
    });
  });

  describe('Logs tab', () => {
    it('should read the first stream and load the events after the forward token', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockDatabasePage({
        [databaseApi(NAME, '/log-streams')]: {
          body: { logStreams: [ERROR_LOG, 'error/mysql-error.log'] },
        },
        [logEventsApi(ERROR_LOG)]: {
          body: {
            events: [{ createdAt: '2026-11-21T13:12:31.744Z', message: 'Database created' }],
            nextForwardToken: 'f/1',
            nextBackwardToken: 'b/0',
          },
        },
        [logEventsApi(ERROR_LOG, 'f/1')]: {
          body: {
            events: [{ createdAt: '2026-11-21T13:13:09.300Z', message: 'Database shutdown' }],
            nextForwardToken: 'f/2',
            nextBackwardToken: 'b/1',
          },
        },
        [databaseApi(NAME, '/events')]: {
          body: {
            events: [
              {
                createdAt: '2026-11-21T13:12:31.744Z',
                message: 'Database created',
                categories: ['creation'],
              },
              {
                createdAt: '2026-11-21T13:13:09.800Z',
                message: 'Database stopped',
                categories: ['availability'],
              },
            ],
          },
        },
      });
      renderApp(`${PAGE}?tab=logs`);
      const logTable = within(await screen.findByRole('table', { name: 'Log events' }));
      expect(await logTable.findByText('Database created')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Load more' }));

      // Assert
      expect(await logTable.findByText('Database shutdown')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'GET', logEventsApi(ERROR_LOG, 'f/1'))).toHaveLength(1);
      const recentEvents = await screen.findAllByText(/^Database (created|stopped)$/);
      expect(recentEvents.map((cell) => cell.textContent)).toEqual([
        'Database created',
        'Database stopped',
        'Database created',
      ]);
    });
  });

  it('should delete the database with a final snapshot and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDatabasePage({ [`DELETE ${databaseApi(NAME)}`]: { status: 204 } });
    renderApp(`${PAGE}?tab=delete`);
    await user.click(await screen.findByRole('button', { name: 'Delete database' }));
    const dialog = within(await screen.findByRole('dialog', { name: `Delete database ${NAME}?` }));
    const snapshotName = dialog.getByRole('textbox', { name: 'Final snapshot name' });

    // Act
    await user.clear(snapshotName);
    await user.type(snapshotName, 'lc-ls-db-1-final');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(
        `Successfully deleted database ${NAME}. Its final snapshot is lc-ls-db-1-final.`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', databaseApi(NAME))).toEqual([
      { finalSnapshotName: 'lc-ls-db-1-final' },
    ]);
    expect(
      await screen.findByRole('searchbox', { name: 'Filter by name, location, tag, or type' }),
    ).toBeInTheDocument();
  });

  it('should say when the database does not exist', async () => {
    // Arrange
    mockDatabasePage({
      [databaseApi(NAME)]: {
        status: 404,
        body: errorBody('NotFoundException', 'The specified resource does not exist'),
      },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('Database not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Databases' })).toBeInTheDocument();
  });
});
