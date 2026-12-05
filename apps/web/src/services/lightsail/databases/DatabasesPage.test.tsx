import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { testRegion } from '../lightsail-test-data';
import { DATABASES_API, databaseApi, testDatabase } from './databases-test-data';

const PAGE = '/lightsail/databases';
const REGION_ROUTE = { '/api/lightsail/catalog/region': { body: { region: testRegion } } };

const mysql = testDatabase({ name: 'lc-ls-db-web', tags: [{ key: 'team', value: 'blue' }] });
const postgres = testDatabase({
  name: 'lc-ls-db-reports',
  engine: 'postgres',
  engineVersion: '18.6',
  blueprintId: 'postgres_18',
  state: 'stopped',
  location: { regionName: 'us-east-1', availabilityZone: 'us-east-1c' },
});

describe('DatabasesPage', () => {
  it("should show the console's empty state without databases", async () => {
    // Arrange
    mockApi({ ...REGION_ROUTE, [DATABASES_API]: { body: { databases: [] } } });

    // Act
    renderApp(PAGE);

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'You have no databases right now.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Create a database and get started!')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create database' })).toHaveAttribute(
      'href',
      '/lightsail/databases/create',
    );
    expect(
      screen.getByRole('searchbox', { name: 'Filter by name, location, tag, or type' }),
    ).toBeVisible();
  });

  it('should show one card per database with its engine, plan, location and state', async () => {
    // Arrange
    mockApi({ ...REGION_ROUTE, [DATABASES_API]: { body: { databases: [mysql, postgres] } } });

    // Act
    renderApp(PAGE);

    // Assert
    const link = await screen.findByRole('link', { name: 'lc-ls-db-web' });
    expect(link).toHaveAttribute('href', '/lightsail/databases/lc-ls-db-web');
    const card = link.closest('li');
    if (!card) throw new Error('No card');
    expect(within(card).getByText('MySQL 8.4.11')).toBeInTheDocument();
    expect(within(card).getByText('1 GB RAM, 2 vCPUs, 40 GB SSD')).toBeInTheDocument();
    expect(await within(card).findByText('Virginia, Zone A (us-east-1a)')).toBeInTheDocument();
    expect(within(card).getByText('Available')).toBeInTheDocument();
    expect(screen.getByText('PostgreSQL 18.6')).toBeInTheDocument();
    expect(screen.getByText('Stopped')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create database' })).toBeInTheDocument();
  });

  it('should filter on tags, location and the resource type', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ ...REGION_ROUTE, [DATABASES_API]: { body: { databases: [mysql, postgres] } } });
    renderApp(PAGE);
    await screen.findByRole('link', { name: 'lc-ls-db-web' });
    const filter = screen.getByRole('searchbox', {
      name: 'Filter by name, location, tag, or type',
    });

    // Act
    await user.type(filter, 'blue');

    // Assert
    expect(screen.getByRole('link', { name: 'lc-ls-db-web' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'lc-ls-db-reports' })).toBeNull();
    expect(screen.getAllByText('1 match')).not.toHaveLength(0);

    // Act
    await user.clear(filter);
    await user.type(filter, 'us-east-1c');

    // Assert
    expect(screen.getByRole('link', { name: 'lc-ls-db-reports' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'lc-ls-db-web' })).toBeNull();

    // Act
    await user.clear(filter);
    await user.type(filter, 'database');

    // Assert
    expect(screen.getAllByText('2 matches')).not.toHaveLength(0);

    // Act
    await user.clear(filter);
    await user.type(filter, 'nothing-like-this');
    await user.click(screen.getByRole('button', { name: 'Clear filter' }));

    // Assert
    expect(screen.getByRole('link', { name: 'lc-ls-db-web' })).toBeInTheDocument();
  });

  it('should stop a database from its card menu and offer Start only when stopped', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...REGION_ROUTE,
      [DATABASES_API]: { body: { databases: [mysql, postgres] } },
      [`POST ${databaseApi('lc-ls-db-web', '/stop')}`]: { status: 204 },
    });
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions for lc-ls-db-web' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Stop' }));

    // Assert
    expect(await screen.findByText('Database lc-ls-db-web is stopping.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', databaseApi('lc-ls-db-web', '/stop'))).toHaveLength(
      1,
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions for lc-ls-db-reports' }));

    // Assert
    expect(await screen.findByRole('menuitem', { name: 'Start' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Reboot' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should delete a database from its card with the final snapshot it names', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...REGION_ROUTE,
      [DATABASES_API]: { body: { databases: [mysql] } },
      [`DELETE ${databaseApi('lc-ls-db-web')}`]: { status: 204 },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Actions for lc-ls-db-web' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Delete database lc-ls-db-web?' }),
    );
    const snapshotName = dialog.getByRole('textbox', { name: 'Final snapshot name' });

    // Act
    await user.clear(snapshotName);
    await user.type(snapshotName, 'lc-ls-db-web-final');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(
        'Successfully deleted database lc-ls-db-web. Its final snapshot is lc-ls-db-web-final.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', databaseApi('lc-ls-db-web'))).toEqual([
      { finalSnapshotName: 'lc-ls-db-web-final' },
    ]);
  });

  it('should skip the final snapshot when it is turned off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...REGION_ROUTE,
      [DATABASES_API]: { body: { databases: [mysql] } },
      [`DELETE ${databaseApi('lc-ls-db-web')}`]: { status: 204 },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Actions for lc-ls-db-web' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Create a final snapshot/ }));
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'DELETE', databaseApi('lc-ls-db-web'))).toEqual([
        { skipFinalSnapshot: true },
      ]),
    );
  });

  it('should offer Retry when the databases cannot be loaded', async () => {
    // Arrange
    mockApi({
      ...REGION_ROUTE,
      [DATABASES_API]: {
        status: 503,
        body: { error: { code: 'EMULATOR_UNREACHABLE', message: 'Cannot reach the emulator' } },
      },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('Failed to load databases')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
