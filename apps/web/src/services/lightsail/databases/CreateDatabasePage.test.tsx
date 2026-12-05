import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  DATABASES_API,
  databaseCatalogRoutes,
  databaseSnapshotApi,
  testDatabase,
  testDatabaseSnapshot,
} from './databases-test-data';

const PAGE = '/lightsail/databases/create';

function mockCreateForm(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    ...databaseCatalogRoutes,
    [DATABASES_API]: { body: { databases: [testDatabase({ name: 'Database-1' })] } },
    [`POST ${DATABASES_API}`]: {
      status: 201,
      body: { database: testDatabase({ name: 'Database-2', state: 'creating' }) },
    },
    ...extra,
  });
}

async function openForm() {
  renderApp(PAGE);
  await screen.findByRole('heading', { level: 1, name: 'Create a database' });
  await screen.findByText('You are creating this database in Virginia, Zone A (us-east-1a)');
}

describe('CreateDatabasePage', () => {
  it('should create a MySQL database with the defaults and a generated password', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    await openForm();
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Database name' })).toHaveValue('Database-2'),
    );
    expect(screen.getByRole('heading', { name: 'MySQL 8.4.11' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^\$15 USD/ })).toBeChecked();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create database' }));

    // Assert
    expect(await screen.findByText('Started creating database Database-2.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DATABASES_API)).toEqual([
      {
        name: 'Database-2',
        bundleId: 'micro_2_0',
        availabilityZone: 'us-east-1a',
        tags: [],
        blueprintId: 'mysql_8_4',
        masterUsername: 'dbmasteruser',
        masterDatabaseName: 'dbmaster',
      },
    ]);
    expect(await screen.findByRole('link', { name: 'Database-1' })).toBeInTheDocument();
  });

  it('should create PostgreSQL with credentials on a High Availability plan in another zone', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    await openForm();

    // Act
    await user.click(
      screen.getByRole('button', { name: 'Change AWS Region and Availability Zone' }),
    );
    const zoneDialog = within(await screen.findByRole('dialog'));
    await user.click(zoneDialog.getByRole('radio', { name: /Zone C/ }));
    await user.click(zoneDialog.getByRole('button', { name: 'Confirm' }));
    await user.click(await screen.findByRole('radio', { name: 'PostgreSQL' }));
    await user.click(screen.getByRole('button', { name: 'Specify login credentials' }));
    const username = screen.getByRole('textbox', { name: 'Master user name' });
    await user.clear(username);
    await user.type(username, 'admin_user');
    await user.type(screen.getByLabelText('Master password'), 'Secret-pass1');
    await user.type(screen.getByLabelText('Confirm master password'), 'Secret-pass1');
    await user.click(screen.getByRole('button', { name: 'Specify the master database name' }));
    const databaseName = screen.getByRole('textbox', { name: 'Master database name' });
    await user.clear(databaseName);
    await user.type(databaseName, 'reports');
    await user.click(screen.getByRole('tab', { name: 'High Availability' }));
    await user.click(screen.getByRole('radio', { name: /^\$60 USD/ }));
    const name = screen.getByRole('textbox', { name: 'Database name' });
    await user.clear(name);
    await user.type(name, 'lc-ls-db-reports');
    await user.click(screen.getByRole('button', { name: 'Create database' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', DATABASES_API)).toEqual([
        {
          name: 'lc-ls-db-reports',
          bundleId: 'small_ha_2_0',
          availabilityZone: 'us-east-1c',
          tags: [],
          blueprintId: 'postgres_18',
          masterUsername: 'admin_user',
          masterDatabaseName: 'reports',
          masterUserPassword: 'Secret-pass1',
        },
      ]),
    );
    expect(screen.getByRole('heading', { name: 'PostgreSQL 18.6' })).toBeInTheDocument();
  });

  it('should refuse a taken name and passwords that do not match', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCreateForm();
    await openForm();
    const name = screen.getByRole('textbox', { name: 'Database name' });
    await user.clear(name);
    await user.type(name, 'Database-1');
    await user.click(screen.getByRole('button', { name: 'Specify login credentials' }));
    await user.type(screen.getByLabelText('Master password'), 'Secret-pass1');
    await user.type(screen.getByLabelText('Confirm master password'), 'Secret-pass2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create database' }));

    // Assert
    expect(screen.getByText('A database named Database-1 already exists.')).toBeInTheDocument();
    expect(screen.getByText("The passwords don't match.")).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DATABASES_API)).toHaveLength(0);
  });

  it('should show the error flash when the emulator refuses the database', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCreateForm({
      [`POST ${DATABASES_API}`]: {
        status: 409,
        body: errorBody(
          'InvalidInputException',
          "a relational database named 'Database-2' already exists",
        ),
      },
    });
    await openForm();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create database' }));

    // Assert
    expect(await screen.findByText('Failed to create database Database-2')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Create a database' }),
    ).toBeInTheDocument();
  });

  describe('from a snapshot', () => {
    const snapshot = testDatabaseSnapshot({ sizeInGb: 80, fromBundleId: 'small_2_0' });

    it("should create a copy on the snapshot's plan without the engine and credentials", async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockCreateForm({
        [databaseSnapshotApi(snapshot.name)]: { body: { snapshot } },
      });
      renderApp(`${PAGE}?snapshot=${snapshot.name}`);
      expect(await screen.findByRole('heading', { name: 'Database snapshot' })).toBeInTheDocument();

      // Act
      await waitFor(() => expect(screen.getByRole('radio', { name: /^\$30 USD/ })).toBeChecked());
      await user.click(screen.getByRole('button', { name: 'Create database' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'POST', DATABASES_API)).toEqual([
          {
            name: 'Database-2',
            bundleId: 'small_2_0',
            availabilityZone: 'us-east-1a',
            tags: [],
            snapshotName: snapshot.name,
          },
        ]),
      );
    });

    it('should rule out plans smaller than the snapshot', async () => {
      // Arrange
      mockCreateForm({ [databaseSnapshotApi(snapshot.name)]: { body: { snapshot } } });

      // Act
      renderApp(`${PAGE}?snapshot=${snapshot.name}`);

      // Assert
      expect(await screen.findByRole('radio', { name: /^\$15 USD/ })).toBeDisabled();
      expect(screen.getByText('Not available for this snapshot')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Pick your database' })).toBeNull();
      expect(screen.queryByRole('heading', { name: 'Optional' })).toBeNull();
    });

    it('should say when the snapshot does not exist', async () => {
      // Arrange
      mockCreateForm({
        [databaseSnapshotApi('lc-ls-db-gone')]: {
          status: 404,
          body: errorBody('NotFoundException', 'The specified resource does not exist'),
        },
      });

      // Act
      renderApp(`${PAGE}?snapshot=lc-ls-db-gone`);

      // Assert
      expect(await screen.findByText('Snapshot not found')).toBeInTheDocument();
    });
  });
});
